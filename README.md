# 舞台大屏模拟器 · stage-simulator

一个面向发布会、峰会和晚宴的 Codex 技能。用场地尺寸或 DXF 网格搭建主屏，导入上屏稿后，从不同座位预览画面的可见范围、结构遮挡和文字大小。

## 使用

将仓库下载或克隆到本机的 Codex 技能目录，文件夹命名为 `stage-simulator`，确保 `SKILL.md` 位于该文件夹根目录。然后在对话中指定项目资料和画面文件夹，例如：

> 用 $stage-simulator 为这次发布会搭建离线主屏模拟器，按座位查看画面，标记舞台遮挡和建议安全区。

## 本地生成与换稿

使用 Python 3.10 或更高版本。在仓库目录运行以下命令初始化一个独立项目。

```sh
python -X utf8 scripts/build.py init "../my-event" --name "发布会"
```

根据[项目参数](references/project.md)修改新项目里的 `stage.json`，将图片放进项目的“画面”文件夹。初始化参数仅供演示。确认尺寸和座位后执行：

```sh
python -X utf8 scripts/build.py build "../my-event"
```

输出为单文件 HTML 和 ZIP。使用支持 WebGL 2 的浏览器打开 HTML 即可离线查看。Windows 本机换图后可双击项目中的“更新模拟器”命令文件。更新过程在本地运行，无需调用模型。

## 场地和测量

- 基础构建只依赖 Python 标准库。需要导入 DXF 时另装 `ezdxf` 和 `numpy`，参见[模型导入](references/cad.md)。
- 红色区域表示所选座位的模拟遮挡，斜线表示屏幕轮廓外，绿色线标记建议安全区。字号为视角估算，精度取决于屏幕映射、座位眼高及已建模的结构。
- 生成的分享文件内嵌所选画面和模型数据。仓库只提供通用工具，活动资料保存在各自的项目目录。

内置 Three.js 的许可见 [assets/LICENSE](assets/LICENSE)。
