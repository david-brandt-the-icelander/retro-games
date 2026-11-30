class_name Online
extends Node
## The shared high-score table on icelander.net (worker/index.ts): a ticket when a run starts, the
## haul with a name when it ends, and the best ten. Only in the browser, where the game is served by
## the Worker: requests go to the page's own origin and carry the sign-in cookie. On the desktop and
## in headless tests it is off and makes no requests at all.

const NAME_MAX := 12
const NAME_PATH := "user://deep_claim_name.cfg"
const TIMEOUT := 12.0          ## seconds before a request counts as failed (Godot's own timeout is off on the web)

var enabled := false
var base := ""                 ## the game's URL, ending in "/"
var ticket := ""               ## this run's ticket, or "" while there is none
var _run := 0                  ## counts runs, so a late ticket for an earlier run is ignored


func _ready() -> void:
	enabled = OS.has_feature("web") and not ("--autotest" in OS.get_cmdline_user_args())
	if enabled:
		# window.location, read as an object: the page's CSP forbids eval.
		var loc: JavaScriptObject = JavaScriptBridge.get_interface("location")
		if loc == null:
			enabled = false
			return
		var path := str(loc.pathname)
		base = str(loc.origin) + path.substr(0, path.rfind("/") + 1)


## Asks for a ticket for the run that has just started. Doesn't wait: the ticket arrives while it plays.
func new_run() -> void:
	_run += 1
	ticket = ""
	if not enabled:
		return
	var run := _run
	var r := await _request("api/run", HTTPClient.METHOD_POST, {})
	if run == _run and r.ok and r.data is Dictionary and r.data.get("id") is String:
		ticket = r.data["id"]


## Sends the run's haul once. Returns {ok, rank, name} or {ok = false, error}.
func submit(who: String, score: int, shaft: int) -> Dictionary:
	if not enabled or ticket == "":
		return {ok = false, error = "no ticket"}
	var body := score_body(ticket, who, score, shaft)
	ticket = ""
	var r := await _request("api/score", HTTPClient.METHOD_POST, body)
	if not r.ok or not (r.data is Dictionary) or not r.data.has("rank"):
		return {ok = false, error = r.error}
	return {ok = true, rank = int(r.data["rank"]), name = str(r.data.get("name", who))}


## The best ten, best first: [{name, score, shaft}], or [] when they can't be had.
func top() -> Array:
	if not enabled:
		return []
	var r := await _request("api/scores", HTTPClient.METHOD_GET, null)
	var out: Array = []
	if r.ok and r.data is Dictionary and r.data.get("scores") is Array:
		for e in r.data["scores"]:
			if e is Dictionary:
				out.append({"name": str(e.get("name", "")), "score": int(e.get("score", 0)), "shaft": int(e.get("shaft", 0))})
	return out


## What POST api/score is sent.
static func score_body(id: String, who: String, score: int, shaft: int) -> Dictionary:
	var n := clean_name(who)
	return {"id": id, "name": n if n != "" else "Anonymous", "score": score, "shaft": shaft}


## A name as the table shows it (as worker/scores.ts cleans it): letters and digits of any alphabet,
## spaces and . ' _ -, at most 12 characters, with at least one letter or digit.
static func clean_name(raw: String) -> String:
	var re := RegEx.create_from_string("[^\\p{L}\\p{N} .'_-]")
	var kept := re.sub(raw.substr(0, 200), "", true)
	kept = RegEx.create_from_string("\\s+").sub(kept, " ", true).strip_edges()
	kept = kept.substr(0, NAME_MAX).strip_edges()
	return kept if RegEx.create_from_string("[\\p{L}\\p{N}]").search(kept) != null else ""


static func load_name() -> String:
	var cfg := ConfigFile.new()
	if cfg.load(NAME_PATH) != OK:
		return ""
	return clean_name(str(cfg.get_value("player", "name", "")))


static func save_name(who: String) -> void:
	var cfg := ConfigFile.new()
	cfg.set_value("player", "name", who)
	cfg.save(NAME_PATH)


# ── HTTP ──

## Sends a request to the game's own origin. Returns {ok, data, error}; never waits more than TIMEOUT.
func _request(path: String, method: int, body: Variant) -> Dictionary:
	var http := HTTPRequest.new()
	# In the browser fetch has already undone any compression. Godot's own timeout counts frames, which
	# stall in a hidden tab, so the wait below keeps the time instead.
	http.accept_gzip = false
	http.timeout = 0.0
	add_child(http)
	var headers := PackedStringArray()
	if body != null:
		headers.append("Content-Type: application/json")
	var err := http.request(base + path, headers, method, "" if body == null else JSON.stringify(body))
	if err != OK:
		http.queue_free()
		return {ok = false, data = {}, error = "can't reach the server"}
	var done := {"r": []}
	http.request_completed.connect(func(result: int, code: int, _h: PackedStringArray, bytes: PackedByteArray) -> void:
		done["r"] = [result, code, bytes])
	var waited := 0.0
	while (done["r"] as Array).is_empty() and waited < TIMEOUT:
		await get_tree().process_frame
		waited += get_process_delta_time()
	if (done["r"] as Array).is_empty():
		http.cancel_request()
		http.queue_free()
		return {ok = false, data = {}, error = "timed out"}
	http.queue_free()
	var r: Array = done["r"]
	var text := (r[2] as PackedByteArray).get_string_from_utf8()
	var data: Variant = JSON.parse_string(text) if text != "" else {}
	if data == null:
		data = {}
	if r[0] != HTTPRequest.RESULT_SUCCESS:
		return {ok = false, data = {}, error = "can't reach the server"}
	var ok: bool = r[1] >= 200 and r[1] < 300
	var error := "" if ok else (str(data.get("error")) if data is Dictionary and data.has("error") else "server error %d" % r[1])
	return {ok = ok, data = data, error = error}
