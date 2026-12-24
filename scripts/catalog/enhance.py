"""Local CPU inference for 6- and 23-block X4 RRDB checkpoints from Real-ESRGAN."""
from pathlib import Path
import sys
import cv2
import hashlib
import torch
from torch.nn import functional as F

WEIGHTS = {
    "f872d837d3c90ed2e05227bed711af5671a6fd1c9f7d7e91c911a61f155e99da": 6,
    "4fa0d38905f75ac06eb49a7951b426670021be3018265fd191d2125df9d682f1": 23,
    "a820b9bde89a874d7599d545567308ce6c128fc8754a53208eda016d40aa81df": 23,
}

def load_model(path):
    expected = WEIGHTS.get(hashlib.sha256(Path(path).read_bytes()).hexdigest())
    if expected is None:
        raise ValueError("Unknown RRDB checkpoint. Check the model source and SHA-256.")
    checkpoint = torch.load(path, map_location="cpu", weights_only=True)
    params = checkpoint.get("params_ema", checkpoint.get("params"))
    if params is None or count_blocks(params) != expected:
        raise ValueError("Unexpected RRDB architecture")
    return params

def count_blocks(params):
    return len({k.split(".")[1] for k in params if k.startswith("body.")})

@torch.inference_mode()
def upscale(src, params):
    def conv(x, name):
        return F.conv2d(x,params[name+".weight"],params[name+".bias"],padding=1)

    def dense(x,prefix):
        parts = [x]
        for i in range(1,5):
            parts.append(F.leaky_relu(conv(torch.cat(parts,1),prefix+str(i)),0.2))
        return x+conv(torch.cat(parts,1),prefix+"5")*0.2

    x = base = conv(src,"conv_first")
    for i in range(count_blocks(params)):
        skip = x
        for j in range(1,4):
            x = dense(x,f"body.{i}.rdb{j}.conv")
        x = skip+0.2*x
    x = base+conv(x,"conv_body")
    for i in [1,2]:
        x = F.leaky_relu(conv(F.interpolate(x,scale_factor=2,mode="nearest"),"conv_up"+str(i)),0.2)
    return conv(F.leaky_relu(conv(x,"conv_hr"),0.2),"conv_last")

if __name__=="__main__":
    torch.set_num_threads(4)
    weights = Path(sys.argv[1])
    model = load_model(weights)
    output = Path(sys.argv[3])
    source = Path(sys.argv[2])
    if output.resolve() == source.resolve():
        raise ValueError("Write enhanced candidates separately from the originals.")
    output.mkdir(exist_ok=True,parents=True)
    model_id = hashlib.sha256(weights.read_bytes()).hexdigest()
    marker = output/".checkpoint"
    if marker.exists() and marker.read_text().strip() != model_id:
        raise ValueError("Use a separate output folder for each checkpoint.")
    if not marker.exists():
        if any(output.glob("*.png")):
            raise ValueError("Unlabelled results found. Choose a fresh output folder.")
        marker.write_text(model_id)
    for file in sorted(source.glob("*.png")):
        dst = output/file.name
        if dst.is_file() and dst.stat().st_mtime>file.stat().st_mtime:
            continue
        image = cv2.imread(str(file),cv2.IMREAD_UNCHANGED)
        if image is None or image.dtype.name != "uint8":
            raise ValueError(f"Expected an 8-bit input image: {file}")
        if image.ndim == 2:
            image = cv2.cvtColor(image,cv2.COLOR_GRAY2BGR)
        alpha = image[:,:,3] if image.shape[2]==4 else None
        rgb = image[:,:,:3][:,:,::-1].copy()
        if max(rgb.shape)>512:
            print("Skip large original",file)
            continue
        data = torch.from_numpy(rgb).permute(2,0,1)[None].float()/255
        result = upscale(data,model)[0].clamp(0,1).mul(255).round().byte().permute(1,2,0).numpy()
        bgr = result[:,:,::-1]
        if alpha is not None:
            bgr = cv2.cvtColor(bgr,cv2.COLOR_BGR2BGRA)
            bgr[:,:,3] = cv2.resize(alpha,None,fx=4,fy=4,interpolation=cv2.INTER_LINEAR)
        if not cv2.imwrite(str(dst),bgr):
            raise IOError(dst)
        print(dst,flush=True)
