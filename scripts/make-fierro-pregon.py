"""Makes public/audio/fierro-viejo/pregon.mp3 from a Piper take.

  pip install piper-tts scipy soundfile imageio-ffmpeg
  python -m piper.download_voices es_MX-ald-medium
  python -m piper -m es_MX-ald-medium -f take.wav --length-scale 1.03 --noise-scale 0.62 \
      --noise-w-scale 0.55 --sentence-silence 0.34 < src/v2/fierro/pregon.txt
  python scripts/make-fierro-pregon.py take.wav public/audio/fierro-viejo/pregon.mp3

The file is the clean voice. The game adds the loudspeaker, the echo and the distance.
See src/v2/fierro/PREGON.md for the licences.
"""
import subprocess, sys
import imageio_ffmpeg, numpy as np, soundfile as sf
from scipy.signal import butter, resample_poly, sosfiltfilt

y, sr = sf.read(sys.argv[1]); y = y.astype(np.float64)
if y.ndim > 1: y = y.mean(axis=1)
# Trim silence at both ends.
on = np.where(np.abs(y) > 0.02)[0]; y = y[max(0, on[0] - int(.04 * sr)): on[-1] + int(.12 * sr)]
# A touch lower and slower: a tired man, not a jingle. 22,050 Hz stretched 200/96 and played at 44.1 kHz is -4 % pitch and speed.
y = resample_poly(y, 200, 96); sr = 44100
y = sosfiltfilt(butter(2, 70, "highpass", fs=sr, output="sos"), y)
# Level: a soft knee, then peak at -1.5 dBFS.
rms = np.sqrt(np.mean(y ** 2)); y = np.tanh(y / (rms * 4.2)) * (rms * 4.2)
y *= 10 ** (-1.5 / 20) / np.max(np.abs(y))
f = int(.012 * sr); y[:f] *= np.linspace(0, 1, f); y[-f * 4:] *= np.linspace(1, 0, f * 4)
sf.write("pregon.wav", y.astype(np.float32), sr, subtype="PCM_16")
subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error", "-i", "pregon.wav", "-ac", "1", "-ar", "44100", "-codec:a", "libmp3lame", "-b:a", "72k", "-map_metadata", "-1",
  "-metadata", "title=Pregón de Fierro Viejo (CDMX Roam)", "-metadata", "comment=Voz sintética: Piper es_MX-ald-medium. Texto original.", sys.argv[2]], check=True)
print("seconds", round(len(y) / sr, 2), "rms dBFS", round(20 * np.log10(np.sqrt(np.mean(y ** 2))), 1))
