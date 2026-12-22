"""Detect cells, OCR captions and rank badges in official contact sheets. Local files only."""
from pathlib import Path
import json, sys
import numpy as np
import cv2
from rapidocr_onnxruntime import RapidOCR

def spans(mask):
    indices = np.where(mask)[0]
    return [(int(g[0]), int(g[-1]+1)) for g in np.split(indices, np.where(np.diff(indices)>5)[0]+1) if len(g)]

def cells(img):
    ink = img.min(2)<222
    result = []
    for top,bottom in spans(ink.sum(1)>14):
        if bottom-top < 90:
            continue
        columns = [(i,j) for i,j in spans(ink[top:bottom].sum(0)>3) if j-i>48]
        row = []
        for i,(left,right) in enumerate(columns):
            lo = (columns[i-1][1]+left)//2 if i else max(0,left-56)
            hi = (columns[i+1][0]+right)//2 if i+1<len(columns) else min(img.shape[1],right+56)
            row.append(([max(lo,left-8),max(0,top-5),min(right+8,hi),min(bottom+5,len(img))],
                        [lo,bottom,hi,min(bottom+106,len(img))]))
        if row:
            result.append(row)
    return result

def signature(crop):
    a = cv2.resize(crop,(64,64),interpolation=cv2.INTER_AREA).astype(float)
    y,x = np.ogrid[-32:32,-32:32]
    a = a[x*x+y*y<29**2]
    return (a-a.mean())/max(1,np.linalg.norm(a-a.mean()))

def rank(sheet, radius, target):
    image = cv2.imread(str(sheet))
    gray = cv2.GaussianBlur(cv2.cvtColor(image,cv2.COLOR_BGR2GRAY),(5,5),1.4)
    hits = cv2.HoughCircles(gray,cv2.HOUGH_GRADIENT,1.2,radius*1.85,param1=75,param2=26,
                            minRadius=int(.92*radius),maxRadius=int(radius*1.06))
    matches = []
    for x,y,r in np.rint(hits[0]).astype(int).tolist() if hits is not None else []:
        pad = int(radius*1.04)
        rect = [max(0,x-pad),max(0,y-pad),min(x+pad,image.shape[1]),min(y+pad,image.shape[0])]
        l,t,h,b = rect
        score = float((target * signature(image[t:b,l:h])).sum())
        matches.append(dict(rect=rect,score=round(score,4)))
    return sorted(matches,key=lambda m:-m["score"])[:2]

def main(manifest, output):
    output.mkdir(exist_ok=True, parents=True)
    engine = RapidOCR(intra_op_num_threads=2,inter_op_num_threads=1)
    images = {}
    for row in manifest:
        path = row["guide"]
        if path not in images:
            img = cv2.imread(path)
            images[path] = (img,cells(img))
        img, grid = images[path]
        r,c = row["cell"]
        rect, (lo,y,hi,end) = grid[r-1][c-1]
        l,t,h,b = rect
        texts,_ = engine(img[y:end,lo:hi],use_cls=False)
        row.update(rect=rect,ocr=" ".join(line[1] for line in (texts or [])))
        if row.get("pack"):
            suffix = ".png" if row["imageUrl"].endswith(".png") else ".jpg"
            sheet = output/"official"/(row["pack"] + suffix)
            if sheet.is_file():
                row["matches"] = rank(sheet,row["radius"],signature(img[t:b,l:h]))
        print(row["id"],row["ocr"],row.get("matches",""),flush=True)
    (output/"scan.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding="utf-8")

if __name__=="__main__":
    main(json.loads(Path(sys.argv[1]).read_text(encoding="utf-8")),Path(sys.argv[2]))
