# 三角初华徽章试导

这个离线工具使用已核对过的 33 款清单。两张最新底图里的位置、商品来源、出现时间依据和例外坐标记录在 `uika-33.json`。新增其他角色时需要先准备对应清单。不要将识别结果当成自动发布指令。

## 本机生成

在项目根目录运行。预先安装项目依赖，准备 Python 3.11、numpy、opencv-python、rapidocr-onnxruntime 和 PyTorch CPU。把参考图保留在清单指定的 picture 目录。模型来自 [Real-ESRGAN 官方发布](https://github.com/xinntao/Real-ESRGAN/releases)，本轮使用 RealESRGAN_x4plus_anime_6B.pth，文件 SHA256 为 `F872D837D3C90ED2E05227BED711AF5671A6FD1C9F7D7E91C911A61F155E99DA`。

```powershell
node scripts/catalog/fetch.mjs .local/reviews
python scripts/catalog/scan.py scripts/catalog/uika-33.json .local/reviews
node scripts/catalog/crop.mjs .local/reviews
python scripts/catalog/enhance.py .local/reviews/RealESRGAN_x4plus_anime_6B.pth .local/reviews/original .local/reviews/enhanced
node --import tsx scripts/catalog/package.ts .local/reviews
```

- 下载器仅访问清单内允许的官方商品域名和指定图片。无法获得官方图的格子会保留为本地参考。图片过大、OCR 未检出、来源或版式变更时应核对后再打包。
- 已匹配且有半径的圆章会从方形裁图中重新定位圆心和边缘。清单的 `shape` 可指定 `circle` 或 `keep`。本次保留挂链、六边形和圆角长方形。缺独立素材时，即使本地样张有轮廓，手动补图仍从原样开始。
- 打包时将同一条轮廓应用到原图和增强图，透明样张放在 `cutouts/original` 和 `cutouts/enhanced`，源文件不变。导入清单保留未裁的图片和归一化坐标 `outline`，在发布前可选原样、识别圆边、圆形、横椭圆或竖椭圆。单张上传及补图时，接近正方形且长边至少 48 像素的图片提供「识别圆边」，先在预览中检查边缘再保存。发布时服务端裁剪并生成透明缩略图，同时留存原始上传文件。主体上的标记会保留。
- 在 `review.html` 对比参考格、官方裁图、轮廓、4 倍增强图和备选。自动匹配使用圆形范围内的颜色相关度，首选分数超过 0.74 且领先次选超过 0.09 才通过。本轮另有人工比对后的坐标白名单。重新采样后要检查候选边缘与普闪差异。小字和闪面可能因增强改变，默认使用原图。
- `audit.json` 保存来源链接、参考格坐标、原图哈希、匹配分数与人工确认信息。仅将有单款证据的日期按日写入，日期依据包括官方开售、预订、发布或计划发售。日期不精确时留空。相同日期在复核页按旧表编号排序。
- 可选的 `existing.json` 用于映射现有系列和款式，并排除重复原图。本轮使用 `{"UIKA-17":{"series":"面包系列","appearanceKey":"正比"}}`，来自正式图鉴只读核对。换环境需重新核对。
- `uika-batch.json` 含私人参考缩略图，仅在图鉴管理的「批量导入图鉴」本地打开。选对 IP、角色和类型，确认使用权限与日期，勾选后按款上传。未选中行及参考缩略图不会提交。支持保存复核进度、重新打开、失败重试。角色、类型、系列及款式相同或同角色同类型原图哈希相同时跳过。
- 生成脚本无需生产数据库。远端实验在隔离库中使用同一管理员命令。严禁将底图、模型或含用户数据的清单纳入 Git 或前端资源。
