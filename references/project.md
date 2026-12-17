# 项目配置

项目里保留 stage.json、模型或尺寸和上屏稿。init 自带演示尺寸，使用前替换。build 写入主屏模拟器.html 及主屏模拟器.zip。双击更新模拟器.cmd 适用于已安装本技能及 Python 的这台 Windows 电脑。收件人只需要 HTML 和支持 WebGL 2 的浏览器。

- name 是界面名称，source 简短写明“场地模型版本”或“按尺寸示意”，seat_note 说明座位来源。pixels 是主屏展开像素 [宽,高]。safe_width 是以展开中线为中心的内容建议宽度（米），未指定时取全幅。eye 为离地眼高，默认 1.2 米。home 为初始座位的从 0 开始的索引，可省略。
- images 指向专用稿件目录，支持相对 stage.json 的路径或绝对路径。只读第一层 JPG、JPEG、PNG、WebP，按文件名自然排序，同名不同扩展名须区分。include 是按指定顺序收录的完整文件名数组，exclude 是排除清单。无稿件先预览可以设置 allow_empty 为 true。若其他资料、过稿截图和成稿混放，明确指定 include 或先把需要的稿件复制到项目的“画面”目录。浏览器的临时导入只替换当前预览，不改文件。
- 画面按整个展开矩形满铺，异形边通过网格裁切。原稿宽高比与画布有差异时提示用户。检测点与视角按座位计算，正文 20 角分与标题 1° 是可读性参考，未计现场前排观众。自定义站位应在主屏前方。
- 坐标统一为米。原点在屏幕中点正下方地面，x 朝观众的右方，y 向上，z 朝观众。stage.json 的 screen.straight 为直屏宽度，height 为发光区高度，bottom 为底部离地高。wing 为单侧按从中心向外排列的 [展开长度米,转向角度数]，两侧镜像。直屏用 []。正角向观众弯，负角回转，零角走直段。角度逐段累加。若实测为折线屏，用 profile 覆盖，例 [[-8,2,1,5],[-6,0,1,6],[6,0,1,6],[8,2,1,5]]，每点为 [x,z,下沿离地高,上沿离地高]，按从左至右顺序，可细分曲线。展开长度和高度用于连续映射。此模式不自动生成镂空。
- seating 中 rows、columns、first、pitch、spacing、rise 依次为排数、列数、首排距离、排距、座宽间距、每排地面升高。非均匀布局以 seat_csv 指定 UTF-8 CSV，列为 band,label,x,z,floor（分区或排号、座号、横向、纵深、地面标高）。seat_csv 优先于 seating，二者均优先于模型中的座位。仅按模型座位时删除示例 seating。缺少实际座位时可放少量参考观察点，标明估算。
- obstacles 是结构数组，box 为 [中心x,底部y,中心z,宽,高,深]。group 可填 stage（平台与围挡）、stairs（台阶）、beam（梁）、person（人物）、sail（帆）、scope（装置）。没有证据的遮挡物删掉。可用 labels 对象重命名 stageOn、rigOn、beam、person、dinner、sail、scope，off 数组指定默认关闭的开关，默认 ["sail","scope"]。
- venue 指向本项目纯模型 JSON，设定后覆盖 screen，obstacles 仍会叠加。复用时删除不需要的示例结构。不要把项目源稿、品牌配置或模型写回技能目录。
