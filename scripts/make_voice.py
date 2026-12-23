"""Tạo gói giọng MC thu sẵn (public/voice/mc.mp3 + mc.json).
Giọng: Piper vi_VN-vais1000-medium, dữ liệu VAIS-1000, giấy phép CC BY 4.0.
Dùng: python3 scripts/make_voice.py <thư mục model> [thư mục model nhận dạng giọng nói]
Cần sherpa-onnx==1.13.8, soundfile, ffmpeg. Có tham số thứ hai thì mỗi con số được đọc nhiều lần
và chỉ giữ bản mà máy nhận dạng nghe ra đúng số đó."""
import json, re, subprocess, sys, pathlib, tempfile
import numpy as np, sherpa_onnx, soundfile as sf
root = pathlib.Path(__file__).resolve().parent.parent
m = pathlib.Path(sys.argv[1])
cfg = sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
    vits=sherpa_onnx.OfflineTtsVitsModelConfig(model=str(m/'vi_VN-vais1000-medium.onnx'), tokens=str(m/'tokens.txt'),
    data_dir=str(m/'espeak-ng-data'), noise_scale=.6, noise_scale_w=.7), num_threads=2))
tts = sherpa_onnx.OfflineTts(cfg)
D = ['không','một','hai','ba','bốn','năm','sáu','bảy','tám','chín']
def read(n):
    if n < 10: return D[n]
    t, u = divmod(n, 10)
    head = 'mười' if t == 1 else D[t] + ' mươi'
    tail = '' if u == 0 else 'lăm' if u == 5 else 'mốt' if u == 1 and t > 1 else 'tư' if u == 4 and t > 1 else D[u]
    return (head + ' ' + tail).strip()
jobs = {f'num-{n}': f'Con số {read(n)}!' for n in range(1, 61)}
jobs |= {f'call-{i+1}': t for i, t in enumerate(json.loads((root/'src/data/calls.json').read_text()))}
for k, arr in json.loads((root/'src/data/lines.json').read_text()).items():
    jobs |= {f'{k}-{i}': t for i, t in enumerate(arr)}
asr = None
if len(sys.argv) > 2:
    f = lambda p: str(next(pathlib.Path(sys.argv[2]).glob(p + '*.onnx')))
    asr = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=f('encoder'), decoder=f('decoder'), joiner=f('joiner'),
        tokens=sys.argv[2] + '/tokens.txt', num_threads=2)
def heard(x, sr):
    y = np.concatenate([np.zeros(sr//2), x, np.zeros(sr//2)]).astype(np.float32)
    st = asr.create_stream(); st.accept_waveform(sr, y); asr.decode_stream(st); return st.result.text.lower().strip()
def synth(id_, text):
    sp = .78 if id_.startswith('num') else .84 if id_.startswith('call') else .92
    if not asr or not id_.startswith(('num', 'call')): return tts.generate(text, sid=0, speed=sp)
    want = read(int(id_.split('-')[1])); first = None
    for k in range(24):
        a = tts.generate(text if k < 12 else text.replace('Con số', 'Số').replace('!', '.'), sid=0, speed=sp * (1 - .02 * (k % 6)))
        first = first or a
        if heard(np.asarray(a.samples), a.sample_rate).endswith('số ' + want): return a
    print('chưa khớp:', id_, text); return first
out, index, blob = root/'public/voice', {}, b''
with tempfile.TemporaryDirectory() as td:
    for id_, text in jobs.items():
        a = synth(id_, text)
        x = np.asarray(a.samples, dtype=np.float32)
        on = np.where(np.abs(x) > .012)[0]
        x = x[max(0, on[0]-600): on[-1]+1800]
        x = x / (np.abs(x).max() + 1e-6) * .89
        wav = f'{td}/a.wav'; sf.write(wav, x, a.sample_rate)
        mp3 = subprocess.run(['ffmpeg','-v','error','-i',wav,'-af','acompressor=threshold=-20dB:ratio=3:makeup=2,alimiter=limit=.92',
            '-ac','1','-b:a','40k','-write_xing','0','-id3v2_version','0','-f','mp3','-'],capture_output=True,check=True).stdout
        index[id_] = [len(blob), len(mp3), round(len(x)/a.sample_rate, 2)]
        blob += mp3
(out/'mc.mp3').write_bytes(blob)
(out/'mc.json').write_text(json.dumps(index, separators=(',',':')))
print(len(index), 'clips', len(blob)//1024, 'KB', round(sum(v[2] for v in index.values())), 's; max call', max(v[2] for k,v in index.items() if k.startswith('call')))
