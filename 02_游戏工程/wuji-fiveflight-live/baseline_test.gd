extends SceneTree
var failures=0
func _initialize():
    call_deferred("run")
func check(x,msg):
    if not x:
        failures+=1
        print("FAIL ",msg)
func run():
    var game=load("res://Flight.tscn").instantiate()
    root.add_child(game)
    game.set_physics_process(false)
    for idx in 5:
        game.show_hangar(idx)
        var code=game.CRAFT[idx][1]
        var plane=game.aircraft
        var a=null
        for m in plane.get_children():
            if m is MeshInstance3D:
                var bounds=m.transform*m.get_aabb()
                a=bounds if a==null else a.merge(bounds)
        print(code, " AABB=",a," rotors=",game.rotors.size())
        check(absf(a.position.y+plane.position.y-.13)<.004,code+" ground")
        check(absf(a.size.x-game.CRAFT[idx][8])<.03 and absf(a.size.z-game.CRAFT[idx][9])<.03,code+" orientation")
        check(game.rotors.size()==[1,2,0,0,0][idx],code+" rotors")
        check(game.mode==game.Phase.HANGAR,code+" menu")
        game.launch()
        for k in 50: game.advance(1./60.,true,true)
        check(game.height_score==0 and game.mode==game.Phase.GROUND,code+" early")
        for k in 115: game.advance(1./60.,true,false)
        for rotor in game.rotors:check(not rotor.rotation.is_zero_approx(),code+" spin")
        for k in 12:game.advance(1./60.,false,false)
        game.advance(1./60.,false,true)
        check(game.mode==game.Phase.AIR,code+" handoff")
        for k in 286:game.advance(1./60.,false,false)
        check(game.mode==game.Phase.REVIEW and game.height_score==25,code+" review")
        game.answer(1-game.CRAFT[idx][11])
        check(not game.correct,code+" wrong")
        game.answer(game.CRAFT[idx][11])
        check(game.correct,code+" correct")
        game.restart()
        check(game.speed==0 and game.height_score==0,code+" reset")
        for k in 489:game.advance(1./60.,true,false)
        check(game.mode==game.Phase.MISSED,code+" overrun")
        game.restart()
        check(game.mode==game.Phase.GROUND and game.aircraft.position.z==49,code+" retry")
        await process_frame
    check(game.solved.size()==5 and game.flown.size()==5,"five")
    print("AIRCRAFT=",game.flown.size()," ANSWERS=",game.solved.size()," ERRORS=",failures)
    game.free()
    quit(1 if failures else 0)

