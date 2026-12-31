"""Rebuild the additional CDMX bank: python synthesize.py <staging-public-dir>.
Only NumPy and SciPy. Mono PCM16 at 22050 Hz, named spans in a JSON header.
"""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfilt

rate = 22050
rng = np.random.default_rng(1975)
rand = rng.uniform
tau = 2 * np.pi
bank = {}


def clock(seconds):
    return np.arange(round(seconds * rate)) / rate


def noise(t, lo, hi):
    filt = butter(2, [lo, hi], fs=rate, btype='bandpass', output='sos')
    x = sosfilt(filt, rng.normal(size=len(t)))
    return x / np.std(x)


def add(y, start, x):
    i = round(start * rate)
    length = min(len(x), len(y) - i)
    if length > 0:
        y[i:i+length] += x[:length]


def save(name, x, seam=0):
    if seam:  # equal-power overlap for noise loops
        n = round(rate * seam)
        a = np.linspace(0, np.pi/2, n)
        x[:n] = x[-n:] * np.cos(a) + x[:n] * np.sin(a)
        x = x[:-n]
    else:
        x[:32] *= np.linspace(0, 1, 32)
        x[-256:] *= np.linspace(1, 0, 256)
    bank[name] = np.rint(x / max(abs(x)) * 29100).astype('<i2')


# Loosely correlated clusters of rustling leaves, different sizes in a gust.
t = clock(9)
x = .38 * noise(t, 130, 1200) + .12 * noise(t, 1400, 4200)
for _ in range(160):
    q = clock(rand(.05, .48))
    add(x, rand(0, 9), noise(q, rand(400, 1800), rand(2400, 6800)) *
        np.hanning(len(q)) * rand(.02, .23))
save('leaves', x * (.62 + .23*np.cos(1.8*t) + .16*np.cos(4*t)), 1)
t = clock(5)
save('road', noise(t, 80, 390) + .47*noise(t, 380, 1700) + .11*noise(t, 2000, 5500), .5)

# Patter with resonant drops on metal awnings, distant wash and a close splash.
for name, seconds, drops in [('rain', 9, 1250), ('splash', .23, 42)]:
    t = clock(seconds)
    x = .4*noise(t, 340, 3800) + .13*noise(t, 3800, 8100) + .26*noise(t, 130, 440)
    for _ in range(drops):
        q = clock(.045)
        f = rand(600, 4300)
        tap = noise(q, f*.68, f*1.5) + 1.3*np.sin(tau*f*q*(1+q*5))
        add(x, rand(0, seconds), rand(.1, 1.12) * tap * np.minimum(1, q*1800) * np.exp(-q*rand(110, 370)))
    save(name, x if name == 'rain' else x*np.hanning(len(t))**.6, 1 if name == 'rain' else 0)
t = clock(6.4)
x = t*0
for delay, decay, gain, hi in [(0, .19, .8, 900), (.08, .44, 1, 255), (.48, 1.15, .88, 136),
                               (1.12, 1.2, .65, 99), (1.88, 1.05, .36, 126), (2.7, .78, .3, 82)]:
    add(x, delay, gain * noise(t, 31, hi) * np.minimum(1, t*210) * np.exp(-t/decay))
save('thunder', x)

# Dry heel contacts and a later, softer transfer of weight to the toe.
for name, lo, hi, grit in [('stone', 200, 920, .09), ('grass', 90, 290, .56), ('gravel', 135, 520, .76)]:
    for i in range(3):
        t = clock(.24)
        x = noise(t, lo, hi)*np.exp(-t/.024) * np.minimum(1, t*500)
        add(x, rand(.034, .059), .45 * noise(t, 95, 400) * np.exp(-t/.023))
        if name == 'stone':
            x += (.43*np.sin(1720*t)+.24*np.sin(6130*t))*np.exp(-t/.041)
        for _ in range(32):
            q = clock(.023)
            add(x, rand(.004, .135), grit*noise(q, 900, 5800 if name == 'gravel' else 3200)
                * np.hanning(len(q)) * rand(.1, .72))
        save(name+str(i), x)

# Café crockery, steam valve, a bicycle freewheel, bus air brakes.
for name, freqs in [('cups', [1210, 2274, 3910]), ('spoon', [1860, 3100, 4680])]:
    t = clock(1.4)
    x = t*0
    for delay, gain in [(0, 1), (.078, .38), (.54, .73), (.68, .52)]:
        pitch = rand(.93, 1.05)
        hit = sum(np.sin(tau*f*pitch*t)*np.exp(-t*(14+j*3)) for j, f in enumerate(freqs))
        add(x, delay, gain * (hit + noise(t, 310, 4800)*np.exp(-t/.013)))
    save(name, x)
t = clock(1.55)
save('steam', (noise(t, 670, 5900)+.85*noise(t, 1380, 1840))*np.minimum(1,t*11)*np.exp(-t*2))
t = clock(.65)
x = t*0
for i in range(26):
    add(x, i*.025, noise(t[:370], 800, 5000)*np.exp(-t[:370]*390)*rand(.4, 1))
save('chain', x, .05)

# Exhaust pressure waves. A one second cycle with an integral number of
# crank revolutions, alternating firing accents and a little intake rasp.
for name, order, rough, bark in [('boxer', 2, .46, 1.2), ('diesel', 3, .32, 1.8),
                                 ('sport', 4, .12, 1.1), ('single', .5, .24, 2.1),
                                 ('six', 3, .13, .76), ('electric', 6, 0, .24)]:
    t = clock(1.1)
    phase = tau*30*t + rough*(.17*np.sin(tau*9*t)+.12*np.sin(tau*3*t))
    wave = sum(np.sin(phase*order*j+.46*j*j) / j**.88 for j in range(1, 12 if name != 'electric' else 3))
    x = np.tanh(wave*bark) * (1+rough*np.sin(phase/2))
    x += rough*(.37*np.sin(phase)+.18*noise(t, 320, 2100)*(1+np.sin(phase*order)))
    # Linear overlap for correlated pitched loops, keep the DC component out.
    n = rate//10
    x[:n] += (x[-n:]-x[:n])*np.linspace(1, 0, n)
    bank[name] = np.rint((x[:rate]-np.mean(x[:rate])) / max(abs(x[:rate]-np.mean(x[:rate]))) * 26800).astype('<i2')

# Two original cart signals. Breath and pressure fall away with the pitch.
for name, points in [('cart', [(0, 1170), (.42, 1860), (1.82, 1825), (2.9, 980)]),
                     ('pipes', [(i*.093, f) for i, f in enumerate(
                         [896, 987, 1138, 1301, 1575, 1854, 2120, 2105, 2085, 1690, 1470, 1300, 1090, 958, 807, 801, 790, 783])])]:
    t = clock(points[-1][0])
    f = np.interp(t, *zip(*points))
    phase = tau*np.cumsum(f*(1+.003*np.sin(35*t)))/rate
    x = np.sin(phase)+.17*np.sin(2*phase)+.11*noise(t, 850, 3800)
    if name == 'pipes':
        x *= .3+.7*np.sin(np.pi*t/.093)**2
    save(name, x*np.minimum(1,t*7)*np.minimum(1,(t[-1]-t)*3))

# Original short cues. Plucked bass, damped strings, mallet overtones and a
# wooden body strike. The last note decays into a pair of very quiet returns.
def cue(name, duration, pulse, line, bass, dark=False):
    t = clock(duration)
    x = t*0
    for part, notes in enumerate((line, bass)):
        for i, key in enumerate(notes):
            if not key:
                continue
            start = pulse*i*(2 if part else 1)
            q = clock(min(duration-start, 1.8))
            freq = 440 * 2**((key-69)/12)
            phase = tau * freq * q
            decay = (.145 if dark else .32) * (1.34 if i == len(notes)-1 else 1)
            body = np.sin(phase)+.28*np.sin(phase*2.003)*np.exp(-q*7)
            overtone = np.sin(phase*(3.01 if part else 4.17))*np.exp(-q*18)
            pluck = .18*noise(q, 250, 1900)*np.exp(-q*64)
            note = (body+.32*overtone+pluck)*np.minimum(1,q*230)*np.exp(-q/decay)
            add(x, start, (.8 if part else 1) * note)
    for delay in [.079, .169]:
        add(x, delay, .12*x.copy())
    save(name, x*np.minimum(1, (t[-1]-t)/.25))


cue('tension', 3.9, .205, [57, 0, 58, 57, 0, 64, 0, 58, 57, 0, 65, 64, 58, 0, 57], [33, 0, 40, 0, 34, 0, 40, 33], True)
cue('success', 2.18, .153, [62, 69, 0, 73, 76, 74], [38, 45, 50])
cue('fail', 2.34, .248, [64, 60, 0, 55, 54], [40, 36, 35])
cue('chase', 4.24, .142, [57, 64, 60, 69, 0, 67, 64, 0, 57, 65, 62, 71, 0, 69, 65, 0, 64, 57, 60, 64, 71, 72, 0, 69],
    [33, 0, 40, 36, 38, 0, 45, 41, 40, 0, 35, 33], True)
cue('calm', 4.65, .384, [64, 0, 71, 69, 0, 66, 0, 62, 64], [38, 45, 42, 36, 40])

dest = Path(sys.argv[1]) / 'ui' / 'roam.bin'
dest.parent.mkdir(parents=True, exist_ok=True)
header = json.dumps({k: len(v) for k, v in bank.items()}).encode()
header += b' ' * (len(header) % 2)
dest.write_bytes(struct.pack('<I', len(header)) + header + b''.join(x.tobytes() for x in bank.values()))
print(dest, dest.stat().st_size, 'bytes', len(bank), 'clips')
