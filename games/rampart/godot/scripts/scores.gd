extends Node
## The shared high-score table (autoload "Scores"): the Worker's api/ (worker/index.ts), reached in the
## browser only. The page is served by the Worker, so requests go to the page's own origin and carry
## the sign-in cookie. A run asks for a ticket when it starts; at the end, a score above 0 with a
## ticket can be saved under a name. Desktop and headless runs make no requests and never wait.

const SAVE_PATH := "user://rampart.cfg"
const NAME_MAX := 12

var enabled := false
var base := ""            ## the game's URL, ending in "/"
var run_id := ""          ## this run's ticket, once the server has issued it
var last_name := ""       ## the name last saved, offered again next time
var _generation := 0      ## a ticket that arrives after a newer run started is dropped


func _ready() -> void:
	enabled = OS.has_feature("web")
	if enabled:
		var loc = JavaScriptBridge.get_interface("location")
		if loc == null:
			enabled = false
		else:
			var path := str(loc.pathname)
			base = str(loc.origin) + path.substr(0, path.rfind("/") + 1)
	var cf := ConfigFile.new()
	if cf.load(SAVE_PATH) == OK:
		last_name = clean_name(str(cf.get_value("scores", "name", "")))


## A name as the table keeps it (worker/scores.ts, cleanName): letters and digits of any alphabet,
## spaces and . ' _ -, at most 12 characters; "" if nothing is left.
static func clean_name(raw: String) -> String:
	var strip := RegEx.create_from_string("[^\\p{L}\\p{N} .'_-]")
	var spaces := RegEx.create_from_string("\\s+")
	var kept := spaces.sub(strip.sub(raw.left(200), "", true), " ", true).strip_edges()
	var cut := kept.left(NAME_MAX).strip_edges()
	return cut if RegEx.create_from_string("[\\p{L}\\p{N}]").search(cut) != null else ""


## The body of a score's request.
static func score_body(id: String, player_name: String, score: int, level: int) -> Dictionary:
	return {id = id, name = clean_name(player_name), score = score, level = level}


## A new run has started: forget the last ticket and ask for one (in the browser only).
func start_run() -> void:
	_generation += 1
	run_id = ""
	if not enabled:
		return
	var gen := _generation
	var r := await _request("api/run", HTTPClient.METHOD_POST, {})
	if gen == _generation and r.ok and r.data is Dictionary and r.data.has("id"):
		run_id = str(r.data.id)


## Whether the run that just ended can go in the table.
func can_submit(score: int) -> bool:
	return enabled and run_id != "" and score > 0


## Sends the run's score once. Returns {ok, rank, name, error}.
func submit(player_name: String, score: int, level: int) -> Dictionary:
	if not can_submit(score):
		return {ok = false, error = "no run to save"}
	var body := score_body(run_id, player_name, score, level)
	run_id = ""
	var cleaned: String = body.name
	if cleaned != "" and cleaned != last_name:
		last_name = cleaned
		var cf := ConfigFile.new()
		cf.load(SAVE_PATH)
		cf.set_value("scores", "name", last_name)
		cf.save(SAVE_PATH)
	var r := await _request("api/score", HTTPClient.METHOD_POST, body)
	if not r.ok or not (r.data is Dictionary) or not r.data.has("rank"):
		return {ok = false, error = "couldn't save the score"}
	return {ok = true, rank = int(r.data.rank), name = str(r.data.name)}


## The best ten: an Array of {name, score, level}, empty if the table can't be reached.
func top() -> Array:
	if not enabled:
		return []
	var r := await _request("api/scores")
	if r.ok and r.data is Dictionary and r.data.get("scores") is Array:
		return r.data.scores
	return []


## Returns {ok, status, data}.
func _request(path: String, method := HTTPClient.METHOD_GET, body: Variant = null) -> Dictionary:
	var http := HTTPRequest.new()
	# In the browser, fetch keeps its own time and has already undone any compression.
	http.timeout = 0.0
	http.accept_gzip = false
	add_child(http)
	var headers := PackedStringArray()
	if body != null:
		headers.append("Content-Type: application/json")
	var err := http.request(base + path, headers, method, "" if body == null else JSON.stringify(body))
	if err != OK:
		http.queue_free()
		return {ok = false, status = 0, data = {}}
	var r: Array = await http.request_completed
	http.queue_free()
	var status: int = r[1]
	var data: Variant = JSON.parse_string((r[3] as PackedByteArray).get_string_from_utf8())
	var ok: bool = r[0] == HTTPRequest.RESULT_SUCCESS and status >= 200 and status < 300
	return {ok = ok, status = status, data = data if data != null else {}}
