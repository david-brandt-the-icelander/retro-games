extends Node
## The shared high-score table on icelander.net (worker/index.ts, worker/scores.ts).
##
## Only in the browser: the game is served by the Worker, so requests go to the page's own origin and
## carry the sign-in cookie, as Gambit's do (games/chess/godot/scripts/api.gd). On the desktop and in
## headless runs `enabled` is false and nothing here touches the network.
##
## A run asks for a ticket when it starts (POST api/run); when it ends, the score goes up once with
## that ticket (POST api/score) and the server answers with its rank. GET api/scores is the top ten.

const NAME_MAX := 12

var enabled := false
var base := ""                 ## the game's URL, ending in "/"
var ticket := ""               ## the current run's ticket, once the server has issued it
var _generation := 0           ## which run a ticket answer belongs to
var _name_rx := RegEx.create_from_string("[^\\p{L}\\p{N} .'_-]")
var _space_rx := RegEx.create_from_string("\\s+")
var _letter_rx := RegEx.create_from_string("[\\p{L}\\p{N}]")


func _ready() -> void:
	if not OS.has_feature("web"):
		return
	# The page's own address, without query or fragment, up to its last "/": .../games/retro/snake/
	var loc: Variant = JavaScriptBridge.get_interface("location")
	if loc == null:
		return
	var path := str(loc.pathname)
	base = str(loc.origin) + path.substr(0, path.rfind("/") + 1)
	enabled = base.begins_with("http")


## A name as the table shows it (the same rule as cleanName in worker/scores.ts): letters and digits of
## any alphabet, spaces and . ' _ -, at most 12 characters; "" if no letter or digit is left.
func clean_name(raw: String) -> String:
	var kept := _space_rx.sub(_name_rx.sub(raw.left(200), "", true), " ", true).strip_edges()
	var cut := kept.left(NAME_MAX).strip_edges()
	return cut if _letter_rx.search(cut) != null else ""


## What POST api/score is sent.
func score_body(id: String, who: String, score: int, length: int) -> Dictionary:
	return {id = id, name = clean_name(who), score = score, length = length}


## Asks for a ticket for the run that has just started. Doesn't wait: the answer lands in `ticket`.
func start_run() -> void:
	_generation += 1
	ticket = ""
	if not enabled:
		return
	var mine := _generation
	var r := await _request("api/run", HTTPClient.METHOD_POST, {})
	if r.ok and mine == _generation and r.data is Dictionary and r.data.has("id"):
		ticket = str(r.data.id)


## Takes the run's ticket for its score; a ticket is used once.
func take_ticket() -> String:
	var t := ticket
	ticket = ""
	_generation += 1
	return t


## Sends a run's score. Returns {ok, status, data: {score, rank, name}, error}.
func submit(id: String, who: String, score: int, length: int) -> Dictionary:
	return await _request("api/score", HTTPClient.METHOD_POST, score_body(id, who, score, length))


## The top ten, best first: [{name, score, length, created}], or [] if they can't be read.
func top() -> Array:
	var r := await _request("api/scores")
	if r.ok and r.data is Dictionary and r.data.get("scores") is Array:
		return r.data.scores
	return []


## Returns {ok, status, data, error}. A failed request is just not ok.
func _request(path: String, method := HTTPClient.METHOD_GET, body: Variant = null) -> Dictionary:
	if not enabled:
		return {ok = false, status = 0, data = {}, error = "offline"}
	var http := HTTPRequest.new()
	# fetch has already undone any compression, and keeps its own time (Godot's timeout counts frames).
	http.accept_gzip = false
	http.timeout = 0.0
	add_child(http)
	var headers := PackedStringArray()
	if body != null:
		headers.append("Content-Type: application/json")
	if http.request(base + path, headers, method, "" if body == null else JSON.stringify(body)) != OK:
		http.queue_free()
		return {ok = false, status = 0, data = {}, error = "can't reach the server"}
	var r: Array = await http.request_completed
	http.queue_free()
	var status: int = r[1]
	var text := (r[3] as PackedByteArray).get_string_from_utf8()
	var data: Variant = JSON.parse_string(text) if text != "" else {}
	if data == null:
		data = {}
	var ok: bool = r[0] == HTTPRequest.RESULT_SUCCESS and status >= 200 and status < 300
	return {ok = ok, status = status, data = data, error = "" if ok else "status %d" % status}
