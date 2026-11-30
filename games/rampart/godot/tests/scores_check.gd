extends SceneTree
## Headless check of the high-score table's Godot side (scripts/scores.gd): names are cleaned as the
## Worker cleans them (worker/scores.ts, cleanName) and the score's request body has the fields the
## Worker expects. Run by scripts/smoke.sh; exits 1 on a failure.

const S = preload("res://scripts/scores.gd")


func _init() -> void:
	var failed := 0
	var cases := [
		["  Davíð  Þór!! <b> ", "Davíð Þór b"],
		["Squadron Leader Smith", "Squadron Lea"],
		["<>!!", ""],
		["O'Neil_2.0-x", "O'Neil_2.0-x"],
		["", ""],
		["   ", ""],
	]
	for c in cases:
		var got := S.clean_name(c[0])
		if got != c[1]:
			printerr("clean_name(%s) = %s, expected %s" % [c[0], got, c[1]])
			failed += 1
	var body := S.score_body("12345678-1234-1234-1234-123456789abc", " <Ace> ", 12340, 3)
	var want := {id = "12345678-1234-1234-1234-123456789abc", name = "Ace", score = 12340, level = 3}
	if JSON.stringify(body, "", true) != JSON.stringify(want, "", true):
		printerr("score_body = %s" % JSON.stringify(body))
		failed += 1
	print("Rampart: scores check %s" % ("failed" if failed else "clean"))
	quit(1 if failed else 0)
