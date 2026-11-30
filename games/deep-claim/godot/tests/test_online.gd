extends SceneTree
## The shared table's client side (scripts/online.gd): names are cleaned as the Worker cleans them, the body
## sent with a score, and that the desktop and headless game never asks the server for anything.
## Run: godot --headless --path godot -s tests/test_online.gd

var failed := 0


func check(ok: bool, what: String) -> void:
	if not ok:
		failed += 1
		printerr("FAIL: " + what)


func _initialize() -> void:
	check(Online.clean_name("  Davíð  Þór!! <b> ") == "Davíð Þór b", "names keep letters of any alphabet: '%s'" % Online.clean_name("  Davíð  Þór!! <b> "))
	check(Online.clean_name("Halvard the Great") == "Halvard the", "names are cut to 12 characters")
	check(Online.clean_name("<>!!") == "", "a name needs a letter or a digit")
	check(Online.clean_name("o'Neil_2.0-x") == "o'Neil_2.0-x", "a name may hold . ' _ -")
	var body := Online.score_body("12345678-1234-1234-1234-123456789abc", "<>", 4200, 3)
	check(body == {"id": "12345678-1234-1234-1234-123456789abc", "name": "Anonymous", "score": 4200, "shaft": 3}, "the score's body: %s" % body)
	var main: Main = load("res://main.tscn").instantiate()
	root.add_child(main)


func _process(_delta: float) -> bool:
	var main: Main = root.get_child(root.get_child_count() - 1)
	check(not main.online.enabled, "off outside the browser")
	main.online.new_run()
	check(main.online.ticket == "" and main.online.get_child_count() == 0, "no request outside the browser")
	main.score = 500
	main._offer_online(2)
	check(main.net == Main.Net.OFF and not main.name_box.visible, "no name entry without a ticket")
	if failed == 0:
		print("PASS: shared-table client")
	quit(1 if failed > 0 else 0)
	return true
