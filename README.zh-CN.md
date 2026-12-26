> **维护地址已变更。** [查看新版源码和文档](https://github.com/duyuuu2159/duyu-offline/blob/main/apps/reliefmint/README.zh-CN.md) · 本仓库保留原有版本与提交记录。

# ReliefMint · 图片转浮雕

[English](README.md) · MIT · 离线使用 · 零运行依赖

把照片或手绘图案变成背面平整、表面起伏的浮雕，导出封闭的 STL 或 OBJ 网格。网页中可以直接旋转真实模型，查看高度图，或保存工程后用命令行批量转换。预览由 CPU 计算，不需要服务器或图形加速接口。

![鲸跃月夜：原创建模示例及中文版工作台](docs/desktop-zh.png)

**指定启动语言。** 交给打印方之前，用中文检查底厚、浮雕高度和尺寸。链接不包含模型；真正交付的是 STL 或 OBJ。 在浏览器地址栏给文件名加 `?lang=zh-CN`（例如 `reliefmint.html?lang=zh-CN`）或 `?lang=en`。不带参数时沿用原来的选择方式，打开后仍可切换。

## 上手

1. 解压仓库，双击 [index.html](index.html)。试试「鲸跃月夜」「山间松林」「交叠涟漪」三幅原创灰度图，或打开本地 PNG、JPEG、WebP、PGM、工程 JSON。也支持拖入。
2. 设置宽度，高度随原图比例变化。底厚是平整基底的厚度，深度是亮部可增加的最大厚度。打开「反转明暗」可让暗部凸起。伽马小于 1 会抬高中间调；平滑以网格间距为单位。关闭边框可让图案延伸至四边。
3. 拖动模型或聚焦画布用方向键旋转；按 + 和 − 缩放，按 0 重置视角。四种材质只影响显示。按 Ctrl / ⌘ + Z 撤销，按住 Shift 重做。也可在[手机界面](docs/mobile-zh.png)触摸旋转。
4. 直接导出 STL，或从旁边的箭头选择 OBJ、8 位高度 PNG、透明预览图或工程。**关闭前记得保存工程**。网页不会上传图片或自动保存。

## 命令行与开发接口

需要 Node.js 20+，不必先安装依赖。输出路径必须是新文件。成功时打印 JSON 摘要，参数、输入或输出错误返回 2。安装本地 npm 包后命令名为 `reliefmint`。

```sh
node tools/convert.cjs examples/ridges.pgm 山脊.stl --quality draft
node tools/convert.cjs examples/ridges.pgm 工程.json --width 80 --no-rim --invert
node tools/convert.cjs 工程.json 浮雕.obj --depth 3.5 --blur 1
node tools/convert.cjs panel.reliefmint.json 鲸跃.stl
node tools/inline.cjs 便携版.html
```

第四行需要先从网页导出工程。命令行读取 JSON 和单幅灰度 PGM（P2 文本或 P5 二进制，最大值为 1–65,535；P5 的 16 位样本按大端读取），其他格式先用浏览器导入。执行 `node tools/convert.cjs --help` 查看参数范围。

```js
const R = require('./src/mesh.js');
const image = {width: 2, height: 2, data: Uint8Array.of(255, 0, 255, 0)};
const model = R.mesh(image, {width: 72, base: 2, depth: 4, rim: false, blur: 0});
console.log(model.volume.toFixed(2)); // 20736.00 mm³
const binary = R.stl(model);
```

## 限制与原理

- 这是矩形高度场，**不是从单张照片推断真实三维结构**。浏览器将透明区域铺白，用 RGB 加权值生成灰度，最长边缩小至不超过 768 像素。宽度可设 20–240 mm。长宽比 1:4 至 4:1，每边至少 2 像素。位图上限 16 MiB、3,200 万像素；PGM 上限 4 MiB、每边 768 像素。请使用来源可信且符合设备内存条件的图片。
- 每个网格顶点最多采样 4 × 4 次。可选反转、伽马与分离式高斯平滑，之后生成边框。高度 = 底厚 + 深度 × 归一化灰度。高度 PNG 是加工后的结果，不是原图。草稿、标准、精细的长边分别划分 96、192、336 段。
- 每格两片三角形，侧壁与顶面共享边缘，底面连接中心点，法线朝外。+Z 向上，图片上边朝 +Y，背面位于 Z=0。90 × 60 mm 标准示例共有 **51,072 个三角面**。最高点随实际图案变化。体积来自对三角网格积分，不是耗材用量。
- STL 和 OBJ 格式不自带单位。**请以毫米导入**，在切片软件检查模型尺寸、最薄处、平台尺寸、细节和层高。建议先打印小样。尚未进行实体打印测试。预览光影不是对材料的精确模拟。
- 工程保存灰度图和建模参数，不保存原文件名、颜色、相机或撤销记录。灰度图仍可能包含私人内容，请核实后分享。

## 测试

`npm test` 测试拓扑、数值、数据格式、命令行及拒绝覆盖等行为。`npm run portable` 构建独立页面。可使用 Python 3.10+ 标准库独立检查 STL：

```sh
python tests/inspect.py 山脊.stl
```

可选浏览器测试需要让 Node 找到 `playwright-core`，并将 `BROWSER_EXE` 指向本机 Chromium 或 Edge。先运行 `npm run test:browser`，再运行 `python tests/inspect.py .qa/browser/panel.stl .qa/browser/panel.obj`。可通过 `STUDIO_PATH` 指向待测 HTML，通过 `QA_OUT` 指定输出目录。测试对比浏览器与命令行字节、边的数量和方向、连通性、欧拉示性数、法线、有向体积。触屏与不同屏宽为模拟。

修改三角化逻辑时，请附小型可复现输入以及体积和拓扑检查。代码与三份原创图案均采用 [MIT 许可](LICENSE)。
