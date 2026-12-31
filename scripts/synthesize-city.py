# All sound is synthesised here from scratch (no samples). Organ-grinder waltz is an original melody.
import numpy as np,wave
from scipy.signal import butter,sosfilt,fftconvolve
from pathlib import Path
import os
folder=Path(os.environ.get("CDMX_AUDIO", Path(__file__).resolve().parents[1] / ".cache/audio"))
folder.mkdir(parents=True,exist_ok=True)
SR=32000
rng=np.random.default_rng(7)
def bp(x,lo,hi,o=2):
    s=butter(o,[max(lo,8)/(SR/2),min(hi,SR/2-100)/(SR/2)],'band',output='sos'); return sosfilt(s,x)
def loopify(x,f):
    n=int(f*SR); w=np.linspace(0,1,n); y=x[:-n].copy(); y[:n]=y[:n]*np.sqrt(w)+x[-n:]*np.sqrt(1-w); return y
def sv(n,x,g=.9,ch=1):
    x=x/np.max(np.abs(x))*g; d=(x*32767).astype('<i2'); 
    with wave.open(str(folder / (n+'.wav')),'wb') as w: w.setnchannels(ch); w.setsampwidth(2); w.setframerate(SR); w.writeframes(d.tobytes())
def env(n,a,d): t=np.arange(n)/SR; return np.minimum(t/a,1)*np.exp(-t/d)
N=lambda s:rng.standard_normal(int(s*SR))
t=np.arange(int(18*SR))/SR
def slow(f,lo=.4): return lo+(1-lo)*(.5+.5*np.sin(2*np.pi*f*t+rng.uniform(0,6)))
city=[]
for c in range(2):
    x=bp(N(18),35,160)*3*slow(1/9)+bp(N(18),160,700)*.8*slow(1/6)+bp(N(18),700,2600)*.18*slow(1/4.5)
    for k in range(9): # distant horns and engines passing
        i=rng.integers(0,int(15*SR)); n=int(rng.uniform(.18,.6)*SR); f=rng.choice([330,392,415,440]); q=np.arange(n)/SR; h=(np.sign(np.sin(2*np.pi*f*q))+np.sign(np.sin(2*np.pi*f*1.26*q)))*np.hanning(n)*rng.uniform(.010,.035); x[i:i+n]+=bp(h,250,1500)
    for k in range(7):
        i=rng.integers(0,int(12*SR)); n=int(5*SR); q=np.arange(n)/SR; f=rng.uniform(55,85); x[i:i+n]+=bp(sum(np.sin(2*np.pi*f*m*q+np.sin(q*2))/m for m in range(1,9))*np.hanning(n),40,700)*rng.uniform(.05,.13)
    city.append(loopify(x,2))
sv('ciudad',np.stack(city,-1),.55,2)
b=np.zeros(int(14*SR)) # plaza murmur: formant-shaped voice babble
for v in range(26):
    p=0; f0=rng.uniform(105,235)
    while p<len(b)-SR:
        n=int(rng.uniform(.09,.26)*SR); q=np.arange(n)/SR; s=sum(np.sin(2*np.pi*f0*(1+.05*np.sin(q*9))*m*q)/m**.8 for m in range(1,16)); F1,F2=rng.uniform(300,800),rng.uniform(900,2200); b[p:p+n]+=(bp(s,F1*.8,F1*1.2)+.6*bp(s,F2*.9,F2*1.1))*np.hanning(n)*rng.uniform(.2,1); p+=n+int(rng.uniform(.01,.5)*SR)
sv('murmullo',loopify(b,1.5),.6)
sv('lluvia',loopify(bp(N(9),900,9000)*.6+bp(N(9),200,900)*.4+np.where(rng.random(9*SR)>.9985,1,0)*N(9)*2.5,1.5),.5)
sv('viento',loopify(bp(N(12),90,520)*(.4+.6*(.5+.5*np.sin(2*np.pi*np.arange(12*SR)/SR/5.2))**2),1.5),.5)
q=np.arange(SR)/SR; e=np.zeros(SR) # engine loop: 4-cylinder, exactly periodic at 1 s
for m,a in[(1,.5),(2,1.),(3,.35),(4,.8),(6,.4),(8,.34),(10,.16),(12,.14),(16,.08)]: e+=a*np.sin(2*np.pi*30*m*q+m*m*.7)
e=np.tanh(e*.8)+.10*bp(np.tile(N(.5),2),200,2500)*(1+np.sin(2*np.pi*60*q)); sv('motor',np.tile(e,1),.8)
n=int(1.0*SR); q=np.arange(n)/SR; h=sum(np.tanh(3*np.sin(2*np.pi*f*q)) for f in(415,523)); sv('claxon',bp(h,300,5000)*np.minimum(1,np.minimum(q/.015,(1.0-q)/.05)),.7)
for k in range(5): n=int(.16*SR); sv(f'paso{k}',bp(N(.16),90,420)*env(n,.002,.022)*1.4+bp(N(.16),1200,5200)*env(n,.001,.012)*.5+np.roll(bp(N(.16),600,3000)*env(n,.002,.018)*.35,int(.035*SR)),.55)
n=int(.5*SR); sv('puerta',bp(N(.5),60,300)*env(n,.002,.05)*2+np.roll(bp(N(.5),800,3500)*env(n,.001,.02),int(.05*SR)),.8)
n=int(1.2*SR); q=np.arange(n)/SR; sv('derrape',bp(sum(np.sin(2*np.pi*f*q+3*np.sin(q*33)) for f in(780,1140,1610))+N(1.2)*1.4,600,3200),.5)
n=int(4*SR); q=np.arange(n)/SR; f=850+380*np.sin(2*np.pi*q/4*1-np.pi/2); sv('sirena',bp(np.tanh(2*np.sin(2*np.pi*np.cumsum(f)/SR)),400,3500),.5)
n=int(.45*SR); sv('golpe',bp(N(.45),50,900)*env(n,.001,.07)*2+bp(N(.45),1500,6000)*env(n,.001,.05)*.6,.9)
# organillero: original waltz in D major with wheezing reed pipes
A=['F#5 1','A5 1','D6 1','C#6 2','B5 1','A5 1','F#5 1','A5 1','G5 3','E5 1','G5 1','B5 1','A5 2','G5 1','F#5 1','E5 1','F#5 1','D5 3','F#5 1','A5 1','D6 1','E6 2','D6 1','C#6 1','B5 1','C#6 1','B5 3','G5 1','B5 1','D6 1','C#6 2','A5 1','B5 1','C#6 1','E6 1','D6 3']
B=['D','D','D','G','G','D','A','D','D','A','G','G','G','A','A','D']; NT={n:i for i,n in enumerate(['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'])}
fr=lambda n:440*2**((NT[n[:-1]]+12*(int(n[-1])+1)-69)/12)
bt=.36; T=48*bt; o=np.zeros(int((T+1)*SR))
def pipe(f,d,a):
    n=int(d*SR); q=np.arange(n)/SR; v=f*(1+.004*np.sin(2*np.pi*5.6*q)); ph=2*np.pi*np.cumsum(v)/SR; s=np.sin(ph)+.5*np.sin(2*ph)+.34*np.sin(3*ph)+.12*np.sin(5*ph)+.4*np.sin(ph*1.006); return (s+rng.standard_normal(n)*.04)*np.minimum(1,np.minimum(q/.02,(d-q)/.05))*a
p=0
for x in A: n,d=x.split(); d=int(d)*bt; s=pipe(fr(n),d*.94,.5); i=int(p*SR); o[i:i+len(s)]+=s; p+=d
CH={'D':('D3','F#4','A4'),'G':('G3','G4','B4'),'A':('A3','G4','C#5')}
for m,c in enumerate(B):
    for k in range(3):
        for nn in([CH[c][0]] if k==0 else CH[c][1:]): s=pipe(fr(nn),bt*.7,.32 if k==0 else .15); i=int((m*3+k)*bt*SR); o[i:i+len(s)]+=s
sv('organillo',bp(o[:int(T*SR)],180,7000),.55)
