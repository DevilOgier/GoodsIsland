"""Local CPU inference for the official Real-ESRGAN x4plus anime 6B checkpoint."""
from pathlib import Path
import sys
import cv2
import torch
from torch.nn import functional as F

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
    for i in range(6):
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
    model = torch.load(sys.argv[1],map_location="cpu",weights_only=True)["params_ema"]
    output = Path(sys.argv[3])
    output.mkdir(exist_ok=True,parents=True)
    for file in sorted(Path(sys.argv[2]).glob("*.png")):
        dst = output/file.name
        if dst.is_file() and dst.stat().st_mtime>file.stat().st_mtime:
            continue
        rgb = cv2.imread(str(file))[:,:,::-1].copy()
        if max(rgb.shape)>512:
            print("Skip large original",file)
            continue
        data = torch.from_numpy(rgb).permute(2,0,1)[None].float()/255
        result = upscale(data,model)[0].clamp(0,1).mul(255).round().byte().permute(1,2,0).numpy()
        if not cv2.imwrite(str(dst),result[:,:,::-1]):
            raise IOError(dst)
        print(dst,flush=True)
