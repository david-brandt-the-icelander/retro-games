extends Node
## The shared high-score table (worker/index.ts), in the browser only.
##
## When a run starts the server issues a ticket (POST api/run); when it ends with a score, the player can
## put a name to it (POST api/score, once per ticket) and sees the rank it got and the top ten
## (GET api/scores). Requests go to the page's own origin, so they carry the site's sign-in cookie.
## On the desktop and in headless runs `enabled` is false and nothing here touches the network.

signal changed

const CONFIG_PATH := "user://thrustbound.cfg"
const NAME_MAX := 12

var enabled := false
var base := ""             ## the game's URL, ending in "/"
var run_id := ""           ## this run's ticket, or "" (none yet, or already used)
var last_name := ""        ## the name last entered, kept on this device
## What the game-over screen shows: "" (nothing online), "entry", "saving", "saved", "failed" or "skipped".
var phase := ""
var rank := 0
var saved_name := ""
var top: Array = []        ## [{name, score, level}], best first, once loaded
var top_failed := false
var _gen := 0              ## bumped every run, so an answer about an earlier run is ignored


func _ready() -> void:
	_load_name()
	if OS.has_feature("web"):
		var loc: JavaScriptObject = JavaScriptBridge.get_interface("location")
		if loc != null:
			var href := str(loc.href).get_slice("#", 0).get_slice("?", 0)
			base = href.substr(0, href.rfind("/") + 1)
			enabled = base.begins_with("http")


## A name as the table shows it: letters and digits of any alphabet, spaces and . ' _ -, at most 12
## characters, or "" if nothing is left (the server cleans it the same way, worker/scores.ts cleanName).
static func clean_name(raw: String) -> String:
	var kept := RegEx.create_from_string("[^\\p{L}\\p{N} .'_-]").sub(raw.left(200), "", true)
	kept = RegEx.create_from_string(" +").sub(kept, " ", true).strip_edges()
	var name := kept.left(NAME_MAX).strip_edges()
	return name if RegEx.create_from_string("[\\p{L}\\p{N}]").search(name) != null else ""


## The body of POST api/score.
static func submission_body(id: String, name: String, score: int, level: int) -> Dictionary:
	return {id = id, name = clean_name(name), score = score, level = level}


## A new run: forget the last one's result and ask for a ticket.
func start_run() -> void:
	_gen += 1
	run_id = ""
	phase = ""
	top = []
	top_failed = false
	changed.emit()
	if not enabled:
		return
	var gen := _gen
	var r := await _request("api/run", HTTPClient.METHOD_POST, {})
	if gen == _gen and r.ok and r.data is Dictionary and r.data.get("id") is String:
		run_id = r.data.id


## Whether the run that just ended can go on the table.
func can_submit(score: int) -> bool:
	return enabled and run_id != "" and score > 0


func open_entry() -> void:
	phase = "entry"
	changed.emit()


func submit(name: String, score: int, level: int) -> void:
	var gen := _gen
	var body := submission_body(run_id, name, score, level)
	run_id = ""
	if body.name != "":
		last_name = body.name
		_save_name()
	phase = "saving"
	changed.emit()
	var r := await _request("api/score", HTTPClient.METHOD_POST, body)
	if gen != _gen:
		return
	if r.ok and r.data is Dictionary and r.data.has("rank"):
		phase = "saved"
		rank = int(r.data.rank)
		saved_name = str(r.data.get("name", body.name))
	else:
		phase = "failed"
	changed.emit()
	await load_top()


func skip() -> void:
	run_id = ""
	phase = "skipped"
	changed.emit()
	await load_top()


func load_top() -> void:
	if not enabled:
		return
	var gen := _gen
	var r := await _request("api/scores")
	if gen != _gen:
		return
	top = []
	top_failed = not (r.ok and r.data is Dictionary and r.data.get("scores") is Array)
	if not top_failed:
		for row in r.data.scores:
			if row is Dictionary:
				top.append({name = str(row.get("name", "")), score = int(row.get("score", 0)), level = int(row.get("level", 1))})
	changed.emit()


## Sends a request to the game's Worker. Returns {ok, data}; a failure of any kind is just not ok.
func _request(path: String, method := HTTPClient.METHOD_GET, body: Variant = null) -> Dictionary:
	var http := HTTPRequest.new()
	# In the browser fetch has already undone any compression, and keeps its own time
	# (Godot's timeout counts frames, which stall in a hidden tab).
	http.accept_gzip = false
	http.timeout = 0.0
	add_child(http)
	var headers := PackedStringArray()
	if body != null:
		headers.append("Content-Type: application/json")
	var err := http.request(base + path, headers, method, "" if body == null else JSON.stringify(body))
	if err != OK:
		http.queue_free()
		return {ok = false, data = {}}
	var r: Array = await http.request_completed
	http.queue_free()
	var text := (r[3] as PackedByteArray).get_string_from_utf8()
	var data: Variant = JSON.parse_string(text) if text != "" else {}
	var ok: bool = r[0] == HTTPRequest.RESULT_SUCCESS and r[1] >= 200 and r[1] < 300 and data != null
	return {ok = ok, data = data if data != null else {}}


func _load_name() -> void:
	var cfg := ConfigFile.new()
	if cfg.load(CONFIG_PATH) == OK:
		last_name = clean_name(str(cfg.get_value("scores", "name", "")))


func _save_name() -> void:
	var cfg := ConfigFile.new()
	cfg.load(CONFIG_PATH)
	cfg.set_value("scores", "name", last_name)
	cfg.save(CONFIG_PATH)
