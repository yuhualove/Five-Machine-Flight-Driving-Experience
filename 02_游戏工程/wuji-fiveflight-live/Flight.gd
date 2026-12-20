extends Node3D
# Five Flight. All aircraft use the same illustrative motion curve.
enum Phase { HANGAR, GROUND, AIR, REVIEW, MISSED }
const CRAFT = [
    ["初教-6","CJ-6","初级教练机","前后两个座位，能坐下学员和教员。","带一位新学员认识飞行，选谁？","初教-6","运-12","串列双座为教学留出了位置。",10.18,8.46,1.73,0],
    ["运-12II","Y-12","轻型多用途运输机","机翼架在机身上方，两侧各有一副螺旋桨。","要给物资安排舱位，选谁？","歼-7","运-12","运输任务需要容纳人员或货物的机舱。",17.24,14.86,.13,1],
    ["强-5","Q-5","航空历史展品 · 强击机","观察尖机鼻和两侧开口，再看看后掠的机翼。","这架模型的进气口画在哪里？","机身两侧","机鼻正中","这件剪影将两侧开口和尖机鼻放在了一起。",9.37,14.68,.13,0],
    ["歼-7","J-7","航空历史展品 · 歼击机","圆形机鼻开口和三角形的主翼，是两处线索。","从正面能看到哪种轮廓？","两副螺旋桨","圆形开口","比较机鼻，就能分清这里的歼-7与强-5。",7.37,13.86,.13,1],
    ["歼-8E","J-8","航空历史展品 · 歼击机","看修长的机身，试着找出后方并排的两个圆口。","这件模型的尾部有几个圆口？","两个","一个","这里用双圆口表现双发轮廓，展签保留系列名。",9.53,18.51,.13,0]]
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
const INK=Color("102e35")
const CREAM=Color("fff6df")
const GOLD=Color("ffcb6a")
const CORAL=Color("ce4029")
const FAINT=Color("c8e1d8")
const PANEL=Color("0b2a32f3")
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
var fail_reason=""
var afterburner_hold=false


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
    TYPE.fallbacks.append(FALLBACK)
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
    st.set_corner_radius_all(7)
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

func fade():
    var grad=Gradient.new()
    grad.offsets=PackedFloat32Array([0,.24,.51,1])
    grad.colors=PackedColorArray([Color("08262df5"),Color("08262dcc"),Color("08262d00"),Color("08262d00")])
    var texture=GradientTexture2D.new()
    texture.gradient=grad
    texture.width=256
    var layer=TextureRect.new()
    layer.texture=texture
    layer.size=Vector2(1280,720)
    layer.mouse_filter=Control.MOUSE_FILTER_IGNORE
    ui.add_child(layer)

func mark():
    rect(48,41,8,34,CORAL)
    rect(61,41,4,34,GOLD)
    text_at("五机试飞场",80,32,210,49,30)
    text_at("FIVE FLIGHT    /    05",81,78,234,25,14,GOLD)

func specimen():
    for rotor in rotors:rotor.rotation.z=0
    var span:float=CRAFT[chosen][8]
    var size:float=maxf(span,CRAFT[chosen][9]*.936)
    var p:Vector3=aircraft.position+Vector3.UP*(0.0 if chosen==0 else 2.36)
    var a=.962+sin(time*.38)*.174
    var side=Vector3(cos(a),0,sin(a))
    camera.fov=34
    var t=p-side*size*.256-Vector3.UP*(size*.034)
    camera.position=t+Vector3(-sin(a),.354,cos(a))*size*1.627
    camera.look_at(t,Vector3.UP)

func show_hangar(i:int):
    chosen=posmod(i,5)
    mode=Phase.HANGAR
    correct=false
    speed=0
    height_score=0
    coast=0
    time=0
    flaps_deployed=false
    cargo_heavy=false
    released=false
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
    specimen()
    fade()
    mark()
    var a=CRAFT[chosen]
    text_at("机型档案     /     0%d   —   05"%(chosen+1),51,182,364,33,18,GOLD)
    text_at(a[0],46,208,425,114,77)
    text_at(a[2],52,330,440,44,26,CREAM)
    rect(53,398,51,4,GOLD)
    var tip=text_at(a[3],51,418,352,90,20,FAINT)
    tip.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
    text_at("轻触机型切换    /    方向键左右选择",52,524,438,40,17)
    rect(0,584,1280,136,PANEL)
    for j in 5:
        var on=chosen==j
        var tag=CRAFT[j][0]
        if solved.has(j):tag+="  ·  通过"
        action(tag,45+j*177,602,163,63,show_hangar.bind(j),GOLD if on else Color("234750"),INK if on else CREAM,20)
    action("开始试飞    ENTER",966,602,265,63,launch,CORAL,CREAM,22)
    text_at("已试飞  %d / 5       已答对  %d / 5"%[flown.size(),solved.size()],46,671,435,30,16,FAINT)
    text_at("虚构场景    /    外观为美术设计    /    数值为游戏设定",654,671,576,30,16,FAINT,true)
    print("SELECT ",a[1])

func launch():
    if mode!=Phase.HANGAR:return
    clear_ui()
    mode=Phase.GROUND
    time=0
    flaps_deployed=false
    cargo_heavy=false
    released=false
    fail_reason=""
    afterburner_hold=false
    _clear_target()
    var m:Dictionary=MISSION[chosen]
    if m.has("target"):
        _spawn_target()
    chase(1)
    rect(35,32,312,96,PANEL)
    text_at("跑道 36    /    "+CRAFT[chosen][1],54,42,267,25,15,GOLD)
    top=text_at("",53,69,293,47,29)
    rect(878,32,364,102,PANEL)
    meter=text_at("",895,42,328,44,21,CREAM,true)
    rect(904,99,312,9,Color("385461"))
    bar=rect(904,99,1,9,GOLD)
    rect(0,579,1280,141,PANEL)
    board=text_at("",43,589,741,64,25)
    text_at("目标  /  "+String(m["objective"]),44,658,480,28,15,FAINT)
    action("重选",536,653,88,40,show_hangar.bind(chosen),Color("31555b"),CREAM,18)
    action("重来 R",635,653,96,40,restart,Color("31555b"),CREAM,18)
    go=action("按住加速   W",772,607,218,81,Callable(),GOLD,INK,23)
    lift=action("抬头   ↑",1005,607,231,81,Callable(),CORAL,CREAM,23)
    go.button_down.connect(func():thrust_hold=true)
    go.button_up.connect(func():thrust_hold=false)
    lift.button_down.connect(func():pitch_hold=true)
    lift.button_up.connect(func():pitch_hold=false)
    update_ui(String(m["tip"]))
    print("ROLL ",CRAFT[chosen][1])

func update_ui(tip):
    board.text=tip
    var m:Dictionary=MISSION[chosen]
    var limit:float=float(m["limit"])
    var goal:float=float(m["goal"])
    var ready=speed>=limit or coast>0
    top.text=CRAFT[chosen][0]+"    /    "+String(m["short"])
    meter.text="速度  %02d      高度  %02d / %02d"%[int(speed),int(height_score),int(goal)]
    bar.size.x=312*clampf(height_score/goal if mode==Phase.AIR else speed/limit,0,1)
    bar.color=Color("8cd8bb") if ready else GOLD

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
    if ok:
        flown[chosen]=true
        text_at("试飞通过     /     "+a[1],48,145,472,72,42)
        text_at("本关完成    ·    已试飞 %d / 5"%flown.size(),51,218,412,34,19,GOLD)
        var ask=text_at(a[4],52,263,401,92,25)
        ask.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
        for j in 2:action(a[5+j],52+j*181,372,168,59,answer.bind(j),CREAM,INK,21)
        exchange=text_at("点选答案，再带着问题看下一架。",52,447,396,89,20,FAINT)
        exchange.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
    else:
        text_at("任务失败",47,182,442,93,48)
        var reason=fail_reason if fail_reason!="" else "再试一次。"
        var msg=text_at(reason,51,287,371,147,24)
        msg.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
    action("重新试飞   R",52,593,188,70,restart,CREAM,INK,21)
    action("换架飞机",258,593,176,70,show_hangar.bind((chosen+1)%5 if ok else chosen),CORAL,CREAM,21)
    print("PASS " if ok else "RETRY ",a[1])

func answer(i):
    if mode!=Phase.REVIEW or correct:return
    if i==CRAFT[chosen][11]:
        correct=true
        solved[chosen]=true
        exchange.text=("五机全通关！让退役的真机，继续上课。" if solved.size()==5 else "答对了！"+CRAFT[chosen][7])
        exchange.add_theme_color_override("font_color",GOLD)
        print("SOLVED ",chosen," ",solved.size())
    else:exchange.text="再看一眼。"+CRAFT[chosen][3]

func _unhandled_key_input(e):
    if not e.pressed or e.echo:return
    if mode==Phase.HANGAR:
        if e.keycode==KEY_LEFT:show_hangar(chosen-1)
        if e.keycode==KEY_RIGHT:show_hangar(chosen+1)
        if e.keycode>=KEY_1 and e.keycode<=KEY_5:show_hangar(e.keycode-KEY_1)
        if e.keycode in [KEY_ENTER,KEY_SPACE]:launch()
    elif mode in [Phase.GROUND,Phase.AIR]:
        if e.keycode==KEY_F:
            flaps_deployed=not flaps_deployed
            print("FLAPS ",CRAFT[chosen][1]," ",flaps_deployed)
        elif e.keycode==KEY_C:
            cargo_heavy=not cargo_heavy
            print("CARGO ",CRAFT[chosen][1]," ",cargo_heavy)
        elif e.keycode==KEY_SPACE and mode==Phase.AIR and String(MISSION[chosen]["kind"])=="strike" and not released:
            released=true
            print("RELEASE ",CRAFT[chosen][1])
        elif e.keycode==KEY_R:
            restart()
    elif e.keycode==KEY_R:restart()
    elif e.keycode==KEY_ESCAPE or ((mode==Phase.REVIEW or mode==Phase.MISSED) and e.keycode==KEY_ENTER):show_hangar(chosen)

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
