extends Node3D
# Five Flight. All aircraft use the same illustrative motion curve.
enum Phase { HANGAR, GROUND, AIR, REVIEW, MISSED }
const CRAFT = [
    ["初教-6","CJ-6","初级教练机","前后两个座位，能坐下学员和教员。","带一位新学员认识飞行，选谁？","初教-6","运-12","串列双座为教学留出了位置。",10.18,8.46,1.73,0],
    ["运-12II","Y-12","轻型多用途运输机","机翼架在机身上方，两侧各有一副螺旋桨。","要给物资安排舱位，选谁？","歼-7","运-12","运输任务需要容纳人员或货物的机舱。",17.24,14.86,.13,1],
    ["强-5","Q-5","航空历史展品 · 强击机","观察尖机鼻和两侧开口，再看看后掠的机翼。","这架模型的进气口画在哪里？","机身两侧","机鼻正中","这件剪影将两侧开口和尖机鼻放在了一起。",9.37,14.68,.13,0],
    ["歼-7","J-7","航空历史展品 · 歼击机","圆形机鼻开口和三角形的主翼，是两处线索。","从正面能看到哪种轮廓？","两副螺旋桨","圆形开口","比较机鼻，就能分清这里的歼-7与强-5。",7.37,13.86,.13,1],
    ["歼-8E","J-8","航空历史展品 · 歼击机","看修长的机身，试着找出后方并排的两个圆口。","这件模型的尾部有几个圆口？","两个","一个","这里用双圆口表现双发轮廓。",9.53,18.51,.13,0]]
const MISSION = [
    {"short":"训练","kind":"height","goal":25.0,"limit":28.0,"ground_speed":34.0,"climb":8.5,"need_flaps":true,
     "controls":"操作：W 加速 · ↑ 抬头 · F 放/收襟翼","tip":"起飞前按 F 放襟翼；离地后按 F 收起。","air_tip":"保持爬升；到 15 m 后按 F 收襟翼，再飞到 25 m。","objective":"起飞并爬升至 25 m（放襟翼起飞，离地后收起）"},
    {"short":"重载","kind":"height","goal":25.0,"limit":31.0,"ground_speed":35.0,"climb":8.0,"need_flaps":true,"need_cargo":true,
     "controls":"操作：W 加速 · C 装/卸重货 · F 放/收襟翼 · ↑ 抬头","tip":"先按 C 装载重货，再按 F 放襟翼；离地后收襟翼。","air_tip":"保持爬升；到 15 m 后按 F 收襟翼，再飞到 25 m。","objective":"重载起飞并爬升至 25 m（重货 + 襟翼）"},
    {"short":"低空","kind":"strike","goal":12.0,"limit":28.0,"ground_speed":34.0,"climb":8.5,
     "target":Vector3(0.0,8.13,-55.0),"hit_radius":16.0,
     "controls":"操作：W 加速 · ↑ 抬头 · Space 投放","tip":"低空接近红色目标，进入范围后按 Space 投放。","objective":"低空接近目标，按 Space 投放"},
    {"short":"截击","kind":"intercept","goal":24.0,"limit":30.0,"ground_speed":35.0,"climb":12.0,"afterburner":true,"min_speed":38.0,
     "target":Vector3(0.0,24.13,-85.0),"hit_radius":14.0,
     "controls":"操作：W 加速 · ↑ 爬升 · Shift 加力","tip":"起飞后按住 Shift 加力，爬升到 24 m 截击红色目标。","objective":"加力截击 24 m 高度的目标"},
    {"short":"高空","kind":"intercept","goal":48.0,"limit":30.0,"ground_speed":35.0,"climb":18.0,"afterburner":true,"min_speed":40.0,
     "target":Vector3(0.0,48.13,-125.0),"hit_radius":16.0,
     "controls":"操作：W 加速 · ↑ 爬升 · Shift 加力","tip":"起飞后按住 Shift 加力，爬升到 48 m 拦截目标。","objective":"高空高速拦截 48 m 高度的目标"}
]
const MODELS = [preload("res://assets/trainer.glb"),preload("res://assets/y12.glb"),preload("res://assets/q5.glb"),preload("res://assets/j7.glb"),preload("res://assets/j8.glb")]
const FIELD = preload("res://assets/airfield.glb")
const TYPE = preload("res://assets/Flight.ttf")
const FALLBACK = preload("res://assets/FlightFallback.ttf")
# The guide points are model-local, measured on the illustrative meshes in assets/.
const GUIDE = [
    ["串列双座",Vector3(-.32,.89,-.16),1.42,"前后分坐的学员和教员都能沿着机身看向前方。","先放襟翼，离地后收起，爬升到 25 m。"],
    ["上单翼",Vector3(-3.8,3.7,-1.6),2.07,"机翼在机身上部，机舱下部能留出装载空间。","装载货物，放襟翼，起飞后收起襟翼。"],
    ["侧面进气口",Vector3(-.97,2.19,-3.5),2.46,"把进气口移到两侧，能让机鼻前方留出空间。","保持低空，在目标圈内投放。"],
    ["机鼻进气口",Vector3(-.34,2.46,-6.56),2.86,"从正面看，空气可以从中心锥周围的开口进入。","离地后加力，截击 24 m 高的目标。"],
    ["双发尾喷口",Vector3(-.49,2.36,8.7),.24,"观察机尾并排的喷口，再与歼-7 的单喷口对比。","保持加力，爬升至 48 m 完成拦截。"]
]
const INK=Color("091e2d")
const CREAM=Color("f8faf6")
const GOLD=Color("ffaf52")
const CORAL=Color("ff805d")
const FAINT=Color("c6d9e6")
const PANEL=Color("081d2ff1")
const LIMIT=28.0
const GOAL=25.0
var mode=Phase.HANGAR
var chosen=0
var aircraft:Node3D
var camera:Camera3D
var rotors:Array[Node3D]=[]
var ui:Control
var field:Node3D
var height_score=0.0
var speed=0.0
var coast=0.0
var seen_window=false
var board:Label
var meter:Label
var top:Label
var bar:ColorRect
var pitch_hold=false
var thrust_hold=false
var time=0.0
var solved={}
var flown={}
var correct=false
var exchange:Label
var go:Button
var lift:Button
var target_root:Node3D
var target_pos=Vector3.ZERO
var flaps_deployed=false
var cargo_heavy=false
var released=false
var drop_window=false
var fail_reason=""
var afterburner_hold=false
var detail=false
var guide_dot:Control
var guide_line:Line2D
var guide_name:Label
var stage_label:Label
var distance_label:Label
var extra:Button
var cargo_button:Button
var lift_bar:ColorRect
var answer_buttons:Array[Button]=[]
var review_label:Label
var result_totals:Label
const SEA=Color("78e6d5")
const SLATE=Color("1c394d")


func _ready():
    field=FIELD.instantiate()
    add_child(field)
    var e=Environment.new()
    var sky=Sky.new()
    var sky_paint=ProceduralSkyMaterial.new()
    sky_paint.sky_top_color=Color("529ace")
    sky_paint.sky_horizon_color=Color("f9eed4")
    sky_paint.sky_curve=.28
    sky_paint.ground_horizon_color=Color("e1ddba")
    sky_paint.ground_bottom_color=Color("86a986")
    sky_paint.ground_curve=.35
    sky.sky_material=sky_paint
    e.sky=sky
    e.background_mode=Environment.BG_SKY
    e.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
    e.ambient_light_color=Color("e1efff")
    e.ambient_light_energy=.425
    e.ambient_light_sky_contribution=0.0
    var w=WorldEnvironment.new()
    w.environment=e
    add_child(w)
    var key=DirectionalLight3D.new()
    key.rotation_degrees=Vector3(-43,-46,0)
    key.light_color=Color("fff3dc")
    key.light_energy=.328
    key.light_specular=.2
    key.shadow_enabled=true
    key.directional_shadow_max_distance=110
    add_child(key)
    # Frame the finite northern runway from the chase camera.
    for i in range(7):
        var h=MeshInstance3D.new()
        var m=SphereMesh.new()
        m.rings=5
        m.radial_segments=12
        h.mesh=m
        var coat=StandardMaterial3D.new()
        coat.albedo_color=[Color("89ae8b"),Color("77a28b"),Color("92b882")][i%3]
        h.material_override=coat
        h.position=Vector3(-165+i*55,-8,-177-12*(i%2))
        h.scale=Vector3(94,27+(i%3)*7,53)
        add_child(h)
    for i in range(13):
        var far_hill=MeshInstance3D.new()
        var peak=SphereMesh.new()
        peak.rings=5
        peak.radial_segments=11
        far_hill.mesh=peak
        var haze=StandardMaterial3D.new()
        haze.albedo_color=[Color("94b4aa"),Color("a6bfab"),Color("92b3b5")][i%3]
        haze.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
        far_hill.material_override=haze
        far_hill.position=Vector3(-390+i*65,-32,-291-26*(i%3))
        far_hill.scale=Vector3(250,56+(i*17)%33,111)
        add_child(far_hill)
    camera=Camera3D.new()
    camera.far=650
    camera.near=.12
    add_child(camera)
    camera.current=true
    var overlay=CanvasLayer.new()
    add_child(overlay)
    ui=Control.new()
    ui.size=Vector2(1280,720)
    ui.mouse_filter=Control.MOUSE_FILTER_IGNORE
    var style=Theme.new()
    if not TYPE.fallbacks.has(FALLBACK):TYPE.fallbacks.append(FALLBACK)
    style.default_font=TYPE
    ui.theme=style
    overlay.add_child(ui)
    show_hangar(0)

func rect(x,y,w,h,c):
    var el=ColorRect.new()
    el.position=Vector2(x,y)
    el.size=Vector2(w,h)
    el.color=c
    el.mouse_filter=Control.MOUSE_FILTER_IGNORE
    ui.add_child(el)
    return el

func text_at(s,x,y,w,h,sz,col=CREAM,center=false):
    var t=Label.new()
    t.position=Vector2(x,y)
    t.size=Vector2(w,h)
    t.text=s
    t.vertical_alignment=VERTICAL_ALIGNMENT_CENTER
    if center:t.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
    t.add_theme_font_size_override("font_size",sz)
    t.add_theme_color_override("font_color",col)
    ui.add_child(t)
    return t

func flat(bg):
    var st=StyleBoxFlat.new()
    st.bg_color=bg
    st.set_corner_radius_all(3)
    return st

func action(s,x,y,w,h,fn,col=CREAM,fg=INK,sz=22):
    var b=Button.new()
    b.position=Vector2(x,y)
    b.size=Vector2(w,h)
    b.text=s
    b.focus_mode=Control.FOCUS_NONE
    b.mouse_default_cursor_shape=Control.CURSOR_POINTING_HAND
    b.add_theme_font_size_override("font_size",sz)
    for k in ["normal","hover","pressed","focus"]:
        b.add_theme_stylebox_override(k,flat(col.lightened(.11) if k=="hover" else col.darkened(.12) if k=="pressed" else col))
        b.add_theme_color_override("font_color" if k=="normal" else "font_"+k+"_color",fg)
    if fn.is_valid():b.pressed.connect(fn)
    ui.add_child(b)
    return b

func clear_ui():
    for n in ui.get_children():
        ui.remove_child(n)
        n.queue_free()
    thrust_hold=false
    pitch_hold=false
    answer_buttons.clear()
    cargo_button=null
    extra=null
    guide_dot=null

func fade():
    var grad=Gradient.new()
    grad.offsets=PackedFloat32Array([0,.27,.54,1])
    grad.colors=PackedColorArray([Color("041322ff"),Color("071c2ef0"),Color("09203600"),Color("09203600")])
    var texture=GradientTexture2D.new()
    texture.gradient=grad
    texture.width=256
    var layer=TextureRect.new()
    layer.texture=texture
    layer.size=Vector2(1280,720)
    layer.mouse_filter=Control.MOUSE_FILTER_IGNORE
    ui.add_child(layer)

func mark():
    var badge=Polygon2D.new()
    badge.polygon=PackedVector2Array([Vector2(0,7),Vector2(19,7),Vector2(25,15),Vector2(28,0),Vector2(31,15),Vector2(37,7),Vector2(56,7),Vector2(44,19),Vector2(34,19),Vector2(28,32),Vector2(22,19),Vector2(12,19)])
    badge.color=CREAM
    badge.position=Vector2(49,40)
    ui.add_child(badge)
    rect(50,40,16,3,GOLD)
    rect(89,40,16,3,GOLD)
    text_at("五机试飞场",119,32,235,45,24)
    text_at("任务决定设计",121,73,267,24,15,GOLD)

func paragraph(s,x,y,w,h,sz,col=FAINT):
    var t=text_at(s,x,y,w,h,sz,col)
    t.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
    return t

func specimen():
    for rotor in rotors:rotor.rotation.z=0
    var size:float=maxf(CRAFT[chosen][8],CRAFT[chosen][9]*.936)
    var p:Vector3=aircraft.position+Vector3.UP*(0.0 if chosen==0 else 2.36)
    var a:float=.992+sin(time*.38)*.149
    var point:Vector3=aircraft.to_global(GUIDE[chosen][1])
    if detail:
        a=GUIDE[chosen][2]
        p=point
        size*=.57 if chosen<2 else .445
    var side=Vector3(cos(a),0,sin(a))
    camera.fov=34
    var target=p-side*size*.281-Vector3.UP*(size*.048)
    camera.position=target+Vector3(-sin(a),.263 if detail else .354,cos(a))*size*1.65
    camera.look_at(target,Vector3.UP)
    if is_instance_valid(guide_dot):
        var screen:Vector2=camera.unproject_position(point)
        var end=Vector2(clampf(screen.x+70,636,1056),clampf(screen.y-106,109,446))
        guide_dot.position=screen-Vector2(6,6)
        guide_line.points=PackedVector2Array([screen,Vector2(end.x,end.y),end+Vector2(26,0)])
        guide_name.position=end+Vector2(26,-17)

func toggle_detail():
    detail=not detail
    hangar_ui()
    specimen()
    print("DETAIL ",CRAFT[chosen][1]," ",detail)

func hangar_ui():
    clear_ui()
    fade()
    mark()
    var a=CRAFT[chosen]
    var g=GUIDE[chosen]
    rect(1000,36,230,73,PANEL)
    text_at("试飞  %d / 5       答对  %d / 5"%[flown.size(),solved.size()],1007,43,216,31,16,CREAM,true)
    for j in 5:rect(1016+j*40,85,36,5,SEA if solved.has(j) else GOLD if flown.has(j) else SLATE)
    text_at("机型档案   /   0%d    ·    "%(chosen+1)+a[1],52,134,380,30,17,GOLD)
    text_at(a[0],46,158,425,101,69)
    text_at(a[2].replace("航空历史展品 · ",""),52,258,433,37,23,CREAM)
    rect(52,317,34,3,GOLD)
    text_at("观察   /   "+g[0],52,333,391,36,20,SEA)
    paragraph(g[3] if detail else a[3],52,371,369,68,19)
    text_at("试飞   /   "+MISSION[chosen]["short"],52,452,398,34,20,GOLD)
    paragraph(g[4],52,485,392,64,18,CREAM)
    action("返回全机   V" if detail else "查看细节   V",1027,494,201,50,toggle_detail,PANEL,CREAM,18)
    if detail:
        guide_line=Line2D.new()
        guide_line.default_color=GOLD
        guide_line.width=2.4
        ui.add_child(guide_line)
        guide_dot=rect(0,0,12,12,GOLD)
        guide_name=text_at(g[0],0,0,150,34,17,INK,true)
        guide_name.add_theme_stylebox_override("normal",flat(GOLD))
    rect(0,574,1280,146,PANEL)
    for j in 5:
        var on=chosen==j
        var tag=CRAFT[j][0]
        action("0%d    "%(j+1)+tag,49+j*177,595,164,61,show_hangar.bind(j),CREAM if on else SLATE,INK if on else CREAM,19)
        if solved.has(j) or on:rect(49+j*177,595,164,4,SEA if solved.has(j) else GOLD)
    action("开始试飞    ENTER",958,595,271,61,launch,GOLD,INK,22)
    text_at("左右键或 1 - 5 选机     /     V 查看细节",51,667,523,32,15,FAINT)
    text_at("机型名称为游戏显示名，场景、涂装与飞行数值均为演示设定",665,667,571,32,15,FAINT,true)

func show_hangar(i:int):
    chosen=posmod(i,5)
    detail=false
    mode=Phase.HANGAR
    correct=false
    speed=0
    height_score=0
    coast=0
    time=0
    flaps_deployed=false
    cargo_heavy=false
    released=false
    drop_window=false
    fail_reason=""
    afterburner_hold=false
    _clear_target()
    clear_ui()
    if is_instance_valid(aircraft):
        remove_child(aircraft)
        aircraft.queue_free()
    aircraft=MODELS[chosen].instantiate()
    add_child(aircraft)
    aircraft.position=Vector3(0,CRAFT[chosen][10],49)
    rotors.clear()
    for k in ["Prop","RotorL","RotorR"]:
        if aircraft.has_node(k):rotors.append(aircraft.get_node(k))
    hangar_ui()
    specimen()
    print("SELECT ",CRAFT[chosen][1])

func launch():
    if mode!=Phase.HANGAR:return
    detail=false
    clear_ui()
    mode=Phase.GROUND
    time=0
    flaps_deployed=false
    cargo_heavy=false
    released=false
    drop_window=false
    fail_reason=""
    afterburner_hold=false
    _clear_target()
    var m:Dictionary=MISSION[chosen]
    if m.has("target"):
        _spawn_target()
    chase(1)
    rect(34,30,302,103,PANEL)
    rect(34,30,5,103,GOLD)
    text_at("跑道 36   /   0%d     "%(chosen+1)+CRAFT[chosen][1],55,42,262,27,16,GOLD)
    top=text_at("",54,69,277,47,27)
    rect(861,30,383,103,PANEL)
    meter=text_at("",878,44,350,41,22,CREAM,true)
    rect(884,100,149,7,SLATE)
    rect(1072,100,149,7,SLATE)
    bar=rect(884,100,1,7,GOLD)
    lift_bar=rect(1072,100,1,7,SEA)
    distance_label=text_at("",458,39,364,44,18,CREAM,true)
    distance_label.add_theme_stylebox_override("normal",flat(PANEL))
    rect(0,557,1280,163,PANEL)
    stage_label=text_at("",43,571,528,29,16,GOLD)
    board=paragraph("",43,602,568,59,21,CREAM)
    text_at("目标  /  "+String(m["objective"]),43,666,562,26,15,FAINT)
    action("选机  Esc",1019,500,106,42,show_hangar.bind(chosen),PANEL,CREAM,15)
    action("重来  R",1136,500,105,42,restart,PANEL,CREAM,15)
    if m.get("need_cargo",false):
        cargo_button=action("",643,594,132,85,toggle_cargo,SLATE,CREAM,16)
    if m.get("need_flaps",false):
        extra=action("",787,594,132,85,toggle_flaps,SLATE,CREAM,16)
    elif m.get("afterburner",false):
        extra=action("加力  Shift",730,594,189,85,Callable(),SLATE,CREAM,19)
        extra.button_down.connect(func():afterburner_hold=true)
        extra.button_up.connect(func():afterburner_hold=false)
    else:
        extra=action("投放  Space",730,594,189,85,drop_payload,SLATE,CREAM,19)
    go=action("加速   W",931,594,149,85,Callable(),GOLD,INK,21)
    lift=action("抬头   ↑",1092,594,149,85,Callable(),CREAM,INK,21)
    go.button_down.connect(func():thrust_hold=true)
    go.button_up.connect(func():thrust_hold=false)
    lift.button_down.connect(func():pitch_hold=true)
    lift.button_up.connect(func():pitch_hold=false)
    update_ui(String(m["tip"]))
    print("ROLL ",CRAFT[chosen][1])

func toggle_flaps():
    flaps_deployed=not flaps_deployed
    print("FLAPS ",CRAFT[chosen][1]," ",flaps_deployed)

func toggle_cargo():
    if mode!=Phase.GROUND:return
    cargo_heavy=not cargo_heavy
    print("CARGO ",CRAFT[chosen][1]," ",cargo_heavy)

func drop_payload():
    if mode!=Phase.AIR or released:return
    released=true
    print("RELEASE ",CRAFT[chosen][1])

func update_ui(tip):
    var m:Dictionary=MISSION[chosen]
    var limit:float=float(m["limit"])
    var goal:float=float(m["goal"])
    var ready=speed>=limit or coast>0
    var ground=mode==Phase.GROUND
    var threshold:float=limit if ground else float(m.get("min_speed",m["ground_speed"]))
    top.text=CRAFT[chosen][0]+"   /   "+String(m["short"])
    meter.text="速度  %02d / %02d      高度  %02d / %02d"%[int(speed),int(threshold),int(height_score),int(goal)]
    bar.size.x=149*clampf(speed/threshold,0,1)
    lift_bar.size.x=149*clampf(height_score/goal,0,1)
    bar.color=SEA if speed>=threshold else GOLD
    stage_label.text="01    /    起飞准备" if ground else "03    /    空中任务"
    distance_label.text="离地速度达到 %d 后抬头"%int(limit) if ground else "目标高度   %d m"%int(goal)
    lift.text="抬头   ↑" if ground else "爬升   ↑"
    go.visible=ground
    if cargo_button:
        cargo_button.text="卸货   C" if cargo_heavy else "装货   C"
        cargo_button.visible=ground
    if m.get("need_flaps",false):
        extra.text="收襟翼   F" if flaps_deployed else "放襟翼   F"
    if ground:
        if m.get("need_cargo",false) and not cargo_heavy:
            tip="按 C 装载货物，再放下襟翼。"
        elif m.get("need_flaps",false) and not flaps_deployed:
            tip="按 F 放下襟翼，准备滑跑。"
        elif ready:
            stage_label.text="02    /    可以离地"
            tip="现在按 ↑ 抬头，离开跑道！"
        elif not pitch_hold and not Input.is_key_pressed(KEY_UP):
            tip="按住 W 加速，速度达到 %d 后按 ↑ 抬头。"%int(limit)
    elif m.get("need_flaps",false):
        if not flaps_deployed:tip="襟翼已收起，继续爬升到 25 m。"
        elif height_score>=15:tip="现在按 F 收起襟翼，继续爬升。"
    elif m.has("target"):
        var d=aircraft.position.distance_to(target_pos)
        distance_label.text="目标距离  %d m     /     范围  %d m"%[ceili(d),int(m["hit_radius"])]
        if m["kind"]=="strike" and d<=float(m["hit_radius"]):
            if not drop_window:print("DROP WINDOW ",CRAFT[chosen][1])
            drop_window=true
            tip="已进入投放范围，现在按空格！"
            distance_label.text="进入范围    /    立即投放"
        elif m.get("afterburner",false):
            tip="按住 Shift 加力，速度达到 %d 后保持至拦截。"%int(threshold)
            if speed>=threshold:tip="速度达标，保持加力接近目标。"
    board.text=tip

func chase(weight:float):
    var p=aircraft.position
    var sz:float=maxf(CRAFT[chosen][8],CRAFT[chosen][9]*.89)
    var centre=p+Vector3.UP*(.09 if chosen==0 else 2.3)
    camera.fov=46
    camera.position=camera.position.lerp(centre+Vector3(sz*.194,sz*.417,sz*1.651),weight)
    camera.look_at(centre+Vector3(0,sz*.035,-sz*.398),Vector3.UP)

func restart():
    show_hangar(chosen)
    launch()

func _clear_target():
    if is_instance_valid(target_root):
        if target_root.get_parent()==self:
            remove_child(target_root)
        target_root.queue_free()
    target_root=null
    target_pos=Vector3.ZERO

func _spawn_target():
    _clear_target()
    var m:Dictionary=MISSION[chosen]
    target_pos=m["target"]
    target_root=Node3D.new()
    target_root.name="MissionTarget"
    add_child(target_root)
    var ball=SphereMesh.new()
    ball.radius=2.0
    ball.height=4.0
    ball.radial_segments=16
    ball.rings=8
    var marker=MeshInstance3D.new()
    marker.mesh=ball
    var coat=StandardMaterial3D.new()
    coat.albedo_color=Color("ff4b2e")
    coat.emission_enabled=true
    coat.emission=Color("ff5a2e")
    coat.emission_energy_multiplier=2.0
    marker.material_override=coat
    marker.position=target_pos
    marker.name="TargetBall"
    target_root.add_child(marker)
    var ring=TorusMesh.new()
    ring.inner_radius=2.35
    ring.outer_radius=2.75
    ring.rings=24
    ring.ring_segments=12
    var halo=MeshInstance3D.new()
    halo.mesh=ring
    var halo_mat=StandardMaterial3D.new()
    halo_mat.albedo_color=Color("ffd36a")
    halo_mat.emission_enabled=true
    halo_mat.emission=Color("ffd36a")
    halo_mat.emission_energy_multiplier=1.6
    halo.material_override=halo_mat
    halo.position=target_pos
    halo.rotation_degrees=Vector3(90,0,0)
    halo.name="TargetHalo"
    target_root.add_child(halo)

func advance(dt:float,gas:bool,pull:bool):
    if mode!=Phase.GROUND and mode!=Phase.AIR:return
    var m:Dictionary=MISSION[chosen]
    var limit:float=float(m["limit"])
    var goal:float=float(m["goal"])
    var kind:String=String(m["kind"])
    var tip:String=String(m["tip"])
    if mode==Phase.GROUND:
        speed=move_toward(speed,float(m["ground_speed"]) if gas else 0.0,(10.5 if gas else 3.75)*dt)
        if coast<=0 and speed>=limit:print("LIFT WINDOW ",CRAFT[chosen][1])
        coast=.78 if speed>=limit else maxf(coast-dt,0)
        if coast>0:
            tip="现在按 ↑ 或轻触抬头，离开跑道！"
            if pull:
                if bool(m.get("need_flaps",false)) and not flaps_deployed:
                    tip="先按 F 放下襟翼，再抬头。"
                elif bool(m.get("need_cargo",false)) and not cargo_heavy:
                    tip="先按 C 装载重货，再抬头。"
                else:
                    mode=Phase.AIR
                    print("AIR ",CRAFT[chosen][1])
        elif pull:tip="抬头太早了，再加速一会儿。"
    if mode==Phase.AIR:
        if bool(m.get("afterburner",false)):
            var boost:bool=Input.is_key_pressed(KEY_SHIFT) or afterburner_hold
            speed=move_toward(speed,52.0 if boost else 36.0,3.0*dt)
        else:
            speed=move_toward(speed,35.0,2.1*dt)
        height_score=minf(goal,height_score+(float(m["climb"]) if pull else float(m["climb"])*.78)*dt)
        aircraft.position.y=CRAFT[chosen][10]+height_score
        aircraft.rotation.x=lerpf(aircraft.rotation.x,.201 if pull else .143,minf(1,dt*2.51))
        if kind=="height":
            tip=String(m.get("air_tip",m["tip"]))
            if height_score>=goal:
                if bool(m.get("need_flaps",false)) and flaps_deployed:
                    tip="按 F 收起襟翼，完成考核。"
                else:
                    tip="考核完成。"
        elif kind=="strike":
            tip="低空接近红色目标，进入范围后按 Space 投放。"
            var dist:float=aircraft.position.distance_to(target_pos)
            if released:
                if dist<=float(m["hit_radius"]):
                    finish(true)
                    return
                fail_reason="投放过早，未命中目标。"
                finish(false)
                return
            elif aircraft.position.z<target_pos.z-8.0:
                fail_reason="飞过目标，未投放。"
                finish(false)
                return
        else:
            tip="按住 Shift 加力，接近红色目标。"
            var near:float=aircraft.position.distance_to(target_pos)
            if near<=float(m["hit_radius"]):
                if speed>=float(m["min_speed"]):
                    finish(true)
                    return
                tip="速度不够，按住 Shift 加力！"
            elif aircraft.position.z<target_pos.z-20.0:
                fail_reason="目标已越过，拦截失败。"
                finish(false)
                return
    aircraft.position.z-=speed*dt
    for rotor in rotors:rotor.rotate_object_local(Vector3.BACK,dt*(4.0+speed*.825))
    chase(minf(dt*6.7,1))
    update_ui(tip)
    if mode==Phase.GROUND and aircraft.position.z< -111:
        fail_reason="冲出跑道。"
        finish(false)
    elif mode==Phase.AIR and kind=="height" and height_score>=goal and (not bool(m.get("need_flaps",false)) or not flaps_deployed):
        finish(true)

func finish(ok:bool):
    clear_ui()
    mode=Phase.REVIEW if ok else Phase.MISSED
    var a=CRAFT[chosen]
    fade()
    mark()
    var accent=SEA if ok else CORAL
    text_at("0%d   /   "%(chosen+1)+a[0]+"     ·     "+MISSION[chosen]["short"],52,133,463,32,18,accent)
    review_label=text_at("试飞通过" if ok else "试飞未通过",48,161,513,88,55)
    rect(52,262,394,2,SLATE)
    if ok:
        flown[chosen]=true
        paragraph(a[4],52,279,416,81,24,CREAM)
        for j in 2:
            var b=action(str(j+1)+"   "+a[5+j],52+j*204,377,192,60,answer.bind(j),SLATE,CREAM,19)
            answer_buttons.append(b)
        exchange=paragraph("选择答案，回想刚才观察到的机身特征。",52,451,402,104,20)
    else:
        paragraph(fail_reason,52,290,410,85,26,CORAL)
        paragraph("再试一次   /   "+MISSION[chosen]["tip"],52,382,402,122,20)
    action("重新试飞   R",52,589,186,64,restart,CREAM if ok else GOLD,INK,20)
    action("下一架   Enter" if ok else "返回机库",251,589,196,64,continue_review,GOLD if ok else SLATE,INK if ok else CREAM,20)
    result_totals=text_at("已试飞  %d / 5     ·     已答对  %d / 5"%[flown.size(),solved.size()],52,663,408,31,16,FAINT)
    print("PASS " if ok else "RETRY ",a[1])

func continue_review():
    show_hangar(chosen+1 if mode==Phase.REVIEW else chosen)

func answer(i):
    if mode!=Phase.REVIEW or correct:return
    var right=i==CRAFT[chosen][11]
    var button=answer_buttons[i]
    for state in ["normal","hover","pressed"]:
        button.add_theme_stylebox_override(state,flat(SEA if right else CORAL))
        button.add_theme_color_override("font_color" if state=="normal" else "font_"+state+"_color",INK)
    if right:
        correct=true
        solved[chosen]=true
        exchange.text="答对了！"+CRAFT[chosen][7]
        exchange.add_theme_color_override("font_color",SEA)
        review_label.text="五机全通关" if solved.size()==5 else "知识点已掌握"
        result_totals.text="已试飞  %d / 5     ·     已答对  %d / 5"%[flown.size(),solved.size()]
        print("SOLVED ",chosen," ",solved.size())
    else:
        exchange.text="再看一眼。"+CRAFT[chosen][3]
        exchange.add_theme_color_override("font_color",GOLD)

func _unhandled_key_input(e):
    if not e.pressed or e.echo:return
    if mode==Phase.HANGAR:
        if e.keycode==KEY_LEFT:show_hangar(chosen-1)
        if e.keycode==KEY_RIGHT:show_hangar(chosen+1)
        if e.keycode==KEY_V:toggle_detail()
        if e.keycode>=KEY_1 and e.keycode<=KEY_5:show_hangar(e.keycode-KEY_1)
        if e.keycode in [KEY_ENTER,KEY_SPACE]:launch()
    elif e.keycode==KEY_ESCAPE:show_hangar(chosen)
    elif e.keycode==KEY_R:restart()
    elif mode in [Phase.GROUND,Phase.AIR]:
        var m:Dictionary=MISSION[chosen]
        if e.keycode==KEY_F and m.get("need_flaps",false):toggle_flaps()
        elif e.keycode==KEY_C and m.get("need_cargo",false):toggle_cargo()
        elif e.keycode==KEY_SPACE and m["kind"]=="strike":drop_payload()
    elif e.keycode==KEY_ENTER:continue_review()
    elif e.keycode in [KEY_1,KEY_2]:answer(e.keycode-KEY_1)

func _physics_process(dt):
    time+=dt
    if mode==Phase.HANGAR:specimen()
    elif mode in [Phase.AIR,Phase.GROUND]:advance(dt,thrust_hold or Input.is_key_pressed(KEY_W),pitch_hold or Input.is_key_pressed(KEY_UP))
    elif mode==Phase.REVIEW:
        var z:float=maxf(CRAFT[chosen][8],CRAFT[chosen][9]*.85)
        var p=aircraft.position+Vector3.UP*(0.0 if chosen==0 else 2.17)
        var t=p-Vector3(.78,0,-.62)*z*.34
        camera.position=camera.position.lerp(t+Vector3(.839,.38,1.09)*z,minf(1,dt*2.8))
        camera.look_at(t,Vector3.UP)
