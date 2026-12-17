# 按图层和句柄提取模型

仅在几何变化时使用。需要 ezdxf、numpy。先执行 `python -X utf8 scripts/cad.py scan "<模型.dxf>"`。摘要包含单位、图层、类型及主要 MESH 的句柄和坐标包围盒。核对平面、立面和屏幕像素图，再选择实物表面。屏幕可能与舞台同层，用句柄精确选取。不要把天屏升降范围、背板、灯带或展开图网格当成主屏前的结构。

在 stage.json 加 cad 配置，下面是语法示例，单位、朝向和句柄均需按当前项目填写。

```json
{
  "cad": {
    "origin": [0,0,0],
    "right_deg": 0,
    "meters_per_unit": 0.001,
    "handles": {"A01":"screen","A02":"skip"},
    "layers": {"台阶":"stairs","台口":"stage","主梁":"beam"},
    "seat_layers": ["观众椅"],
    "seat_floor": 0
  },
  "venue":"cad-venue.json",
  "obstacles":[]
}
```

- 适用于 Z 向上、单一主屏的 ASCII DXF。origin 为 DXF 原单位下的主屏中心正下方地面坐标，right_deg 为观众看向屏幕时向右的向量在 CAD XY 平面相对 +X 轴的逆时针角度。0° 时正前方为 +Y。DXF 毫米用 0.001。图层/句柄匹配区分大小写，句柄优先。screen 只选择发光面，skip 排除特定实体。受支持的实体为模型空间 MESH、3DFACE，适合随横向坐标变化的竖直曲面。复杂多屏、回折、背面重复、实体块和嵌套结构须先展开或另行适配。
- seat_layers 取普通单椅 INSERT 的世界插入点并按 seat_floor 米估算地面，块原点偏离椅面中心时需校正。座位表另给时优先用 seat_csv。采用 CAD 座位时移除默认 seating 和 seat_csv。未提供真实椅子或桌布网格时用示意座位，不据此承诺真实视线无遮挡。
- 执行 `python -X utf8 scripts/cad.py extract "<模型.dxf>" "<模拟器目录>"` 写出 cad-venue.json。对照图纸核对输出高度、展开宽度、座位数和方向，再 build。几何改变时更新缓存，只有图片改变时直接 build。既有手工校正模型应独立保存。
- 缓存仅含几何。path 为按顺序的 [x,z,累计展开米数]，bounds 为 [下沿,上沿]，screen 和 parts 使用 v、i（小端 float32 三维坐标、uint32 三角索引，base64），screen.uv 为同样编码的 float32 展开坐标，V 向上。seats 每项至少含 x,z，可加 band,label,floor。tables 可以为空数组。
