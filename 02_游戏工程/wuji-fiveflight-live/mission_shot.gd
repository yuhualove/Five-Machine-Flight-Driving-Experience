extends SceneTree
var game
func _initialize():
    call_deferred("run")

func _shot(path:String)->bool:
    await RenderingServer.frame_post_draw
    var img=root.get_texture().get_image()
    if img==null or img.is_empty(): return false
    return img.save_png(path)==OK

func run():
    var folder=OS.get_cmdline_user_args()[0]
    DirAccess.make_dir_recursive_absolute(folder)
    game=load("res://Flight.tscn").instantiate()
    root.add_child(game)
    game.set_physics_process(false)
    for idx in [0,2,3]:
        game.show_hangar(idx)
        await process_frame
        await process_frame
        await _shot(folder.path_join("menu_%d.png"%idx))
        var m:Dictionary=game.MISSION[idx]
        game.launch()
        if bool(m.get("need_flaps",false)): game.flaps_deployed=true
        var guard=0
        while game.mode==game.Phase.GROUND and game.speed<float(m["limit"]) and guard<1200:
            game.advance(1.0/60.0,true,false)
            guard+=1
        for k in 6: game.advance(1.0/60.0,false,false)
        game.advance(1.0/60.0,false,true)
        if bool(m.get("need_flaps",false)): game.flaps_deployed=false
        if bool(m.get("afterburner",false)): game.afterburner_hold=true
        if idx==0:
            for k in 100: game.advance(1.0/60.0,false,true)
        elif idx==2:
            guard=0
            while game.mode==game.Phase.AIR and game.aircraft.position.distance_to(game.target_pos)>24.0 and guard<900:
                game.advance(1.0/60.0,false,true)
                guard+=1
        elif idx==3:
            guard=0
            while game.mode==game.Phase.AIR and game.aircraft.position.distance_to(game.target_pos)>26.0 and guard<900:
                game.advance(1.0/60.0,false,true)
                guard+=1
        await process_frame
        await _shot(folder.path_join("flight_%d.png"%idx))
        print("CAPTURE ",idx," mode=",game.mode," pos=",game.aircraft.position," target=",game.target_pos)
    quit(0)
