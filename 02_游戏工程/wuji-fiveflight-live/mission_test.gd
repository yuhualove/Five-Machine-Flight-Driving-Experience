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
        var m:Dictionary=game.MISSION[idx]
        var code=game.CRAFT[idx][1]
        game.launch()
        if bool(m.get("need_flaps",false)): game.flaps_deployed=true
        if bool(m.get("need_cargo",false)): game.cargo_heavy=true
        if bool(m.get("afterburner",false)): game.afterburner_hold=true
        var guard=0
        while game.mode==game.Phase.GROUND and game.speed<float(m["limit"]) and guard<1200:
            game.advance(1.0/60.0,true,false)
            guard+=1
        check(game.mode==game.Phase.GROUND,code+" ground before pull")
        for k in 6:
            game.advance(1.0/60.0,false,false)
        game.advance(1.0/60.0,false,true)
        check(game.mode==game.Phase.AIR,code+" liftoff")
        if bool(m.get("need_flaps",false)): game.flaps_deployed=false
        guard=0
        while game.mode!=game.Phase.REVIEW and game.mode!=game.Phase.MISSED and guard<1800:
            if String(m["kind"])=="strike" and not game.released:
                if game.aircraft.position.distance_to(game.target_pos)<=float(m["hit_radius"])*.85:
                    game.released=true
            game.advance(1.0/60.0,false,true)
            guard+=1
        check(game.mode==game.Phase.REVIEW,code+" mission review (mode=%s reason=%s pos=%s speed=%.1f)"%[str(game.mode),game.fail_reason,str(game.aircraft.position),game.speed])
        if game.mode==game.Phase.REVIEW:
            game.answer(1-game.CRAFT[idx][11])
            check(not game.correct,code+" wrong answer")
            game.answer(game.CRAFT[idx][11])
            check(game.correct,code+" correct answer")
        game.restart()
        check(game.mode==game.Phase.GROUND and game.speed==0,code+" restart")
        await process_frame
    check(game.solved.size()==5 and game.flown.size()==5,"five missions solved")
    print("MISSIONS=",game.flown.size()," ANSWERS=",game.solved.size()," ERRORS=",failures)
    game.free()
    quit(1 if failures else 0)
