extends CanvasLayer
## The shared high-score table on icelander.net (worker/scores.ts in the game's folder).
##
## In the browser only: when a run starts it asks the Worker for a ticket (POST api/run); when the run ends
## with a score, the game-over screen offers a name entry, sends the score with the ticket (POST api/score),
## and shows the rank it got and the top ten (GET api/scores). The page is served by the same Worker, so the
## requests go to the page's origin and carry the sign-in cookie. On the desktop and headless (the autotest)
## it makes no requests at all. A failed request only says the score couldn't be saved.

signal closed

const PATH := "/games/retro/swarmhold/"
const NAME_MAX := 12
const SETTINGS := "user://highscores.cfg"
const GOLD := Color(1.0, 0.62, 0.3)
const CREAM := Color(1, 0.93, 0.8)

var hud
var base := ""                 ## the game's URL, ending in "/"; empty when not in a browser

var _ticket := ""
var _gen := 0                  ## counts runs, so answers for an earlier run are ignored
var _score := 0
var _level := 1
var _entering := false
var _closed_at := -100000
var _panel: PanelContainer
var _entry: HBoxContainer
var _prompt: Label
var _name: LineEdit
var _save: Button
var _skip: Button
var _status: Label
var _table: GridContainer


func _ready() -> void:
	layer = 5
	process_mode = Node.PROCESS_MODE_ALWAYS
	if OS.has_feature("web"):
		var loc = JavaScriptBridge.get_interface("location")
		if loc != null:
			base = str(loc.origin) + PATH
	_build()
	get_viewport().size_changed.connect(_fit)
	_fit()


func online() -> bool:
	return base != ""


## True while the name entry is open, and for a moment after it closes, so the key or click that
## closed it doesn't also start a new run or turn the camera.
func is_blocking() -> bool:
	return _entering or Time.get_ticks_msec() - _closed_at < 300


# ------------------------------------------------------------------- the run

## A run has started: forget the last ticket and, in the browser, ask for a new one (without waiting).
func run_started() -> void:
	_gen += 1
	_ticket = ""
	_entering = false
	_panel.visible = false
	if not online():
		return
	var gen := _gen
	var r := await _request("api/run", HTTPClient.METHOD_POST, {})
	if gen == _gen and r.ok and r.data is Dictionary and r.data.has("id"):
		_ticket = str(r.data.id)


## The run has ended. Offers the name entry if the score can go on the table; returns whether it did.
func offer(score: int, level: int) -> bool:
	if not online() or score <= 0 or _ticket == "":
		return false
	_score = score
	_level = level
	_entering = true
	_prompt.text = "YOUR NAME FOR THE HIGH-SCORE TABLE"
	_entry.visible = true
	_save.disabled = false
	_skip.disabled = false
	_name.text = _last_name()
	_status.text = "ENTER to save   ·   ESC to skip"
	_panel.visible = true
	_name.grab_focus()
	_name.caret_column = _name.text.length()
	_load_table(_gen)
	return true


func _submit() -> void:
	if not _entering:
		return
	_close_entry()
	var player_name := clean_name(_name.text)
	_remember_name(player_name)
	var gen := _gen
	var body := request_body(_ticket, player_name, _score, _level)
	_ticket = ""
	_prompt.text = "SCORE %d" % _score
	_status.text = "Saving…"
	var r := await _request("api/score", HTTPClient.METHOD_POST, body)
	if gen != _gen:
		return
	if r.ok and r.data is Dictionary and r.data.has("rank"):
		_status.text = "Saved as %s   ·   number %d on the table" % [str(r.data.get("name", player_name)), int(r.data.rank)]
	else:
		_status.text = "The score couldn't be saved."
	_load_table(gen)


func _skip_entry() -> void:
	if not _entering:
		return
	_close_entry()
	_ticket = ""
	_panel.visible = false


func _close_entry() -> void:
	_entering = false
	_closed_at = Time.get_ticks_msec()
	_entry.visible = false
	_name.release_focus()
	closed.emit()


func _input(event: InputEvent) -> void:
	if not _entering or not (event is InputEventKey) or not event.pressed or event.echo:
		return
	match event.physical_keycode:
		KEY_ENTER, KEY_KP_ENTER:
			get_viewport().set_input_as_handled()
			_submit()
		KEY_ESCAPE:
			get_viewport().set_input_as_handled()
			_skip_entry()


func _load_table(gen: int) -> void:
	var r := await _request("api/scores")
	if gen != _gen or not r.ok or not (r.data is Dictionary) or not (r.data.get("scores") is Array):
		return
	show_table(r.data.scores)


## Shows rows of {name, score, level}, best first.
func show_table(rows: Array) -> void:
	for c in _table.get_children():
		c.queue_free()
	_table.visible = not rows.is_empty()
	if rows.is_empty():
		return
	for h in ["NO", "NAME", "SCORE", "LEVEL"]:
		_cell(h, 14, Color(1, 1, 1, 0.6), h != "NAME")
	var i := 0
	for row in rows:
		if not (row is Dictionary):
			continue
		i += 1
		var c := GOLD if i == 1 else CREAM
		_cell(str(i), 17, c, true)
		_cell(str(row.get("name", "")), 17, c, false)
		_cell(str(int(row.get("score", 0))), 17, c, true)
		_cell(str(int(row.get("level", 0))), 17, c, true)


# ------------------------------------------------------- names and requests

## The name as the table keeps it (worker/scores.ts cleanName): letters and digits of any alphabet,
## spaces and . ' _ -, at most 12 characters; empty if nothing is left.
static func clean_name(raw: String) -> String:
	var kept := RegEx.create_from_string("[^\\p{L}\\p{N} .'_-]").sub(raw.substr(0, 200), "", true)
	kept = RegEx.create_from_string("\\s+").sub(kept, " ", true).strip_edges()
	var player_name := kept.substr(0, NAME_MAX).strip_edges()
	return player_name if RegEx.create_from_string("[\\p{L}\\p{N}]").search(player_name) != null else ""


## The body of POST api/score.
static func request_body(ticket: String, player_name: String, score: int, level: int) -> Dictionary:
	return {id = ticket, name = player_name, score = score, level = level}


func _last_name() -> String:
	var cfg := ConfigFile.new()
	if cfg.load(SETTINGS) != OK:
		return ""
	return clean_name(str(cfg.get_value("player", "name", "")))


func _remember_name(player_name: String) -> void:
	if player_name == "":
		return
	var cfg := ConfigFile.new()
	cfg.load(SETTINGS)
	cfg.set_value("player", "name", player_name)
	cfg.save(SETTINGS)


## Sends a request to the Worker. Returns {ok, status, data}.
func _request(path: String, method := HTTPClient.METHOD_GET, body: Variant = null) -> Dictionary:
	if not online():
		return {ok = false, status = 0, data = {}}
	var http := HTTPRequest.new()
	# In the browser fetch has already undone any compression and keeps its own time.
	http.accept_gzip = false
	http.timeout = 0.0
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


# ------------------------------------------------------------------- the panel

func _build() -> void:
	_panel = PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0.08, 0.05, 0.03, 0.72)
	sb.set_corner_radius_all(14)
	sb.border_color = Color(1, 1, 1, 0.25)
	sb.set_border_width_all(1)
	sb.set_content_margin_all(18)
	_panel.add_theme_stylebox_override("panel", sb)
	_panel.visible = false
	add_child(_panel)

	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 10)
	_panel.add_child(box)
	_prompt = _label("", 15, Color(1, 1, 1, 0.8))
	_prompt.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(_prompt)

	_entry = HBoxContainer.new()
	_entry.add_theme_constant_override("separation", 10)
	box.add_child(_entry)
	_name = LineEdit.new()
	_name.max_length = NAME_MAX
	_name.placeholder_text = "Anonymous"
	_name.custom_minimum_size = Vector2(280, 44)
	_name.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_name.add_theme_font_override("font", hud._font)
	_name.add_theme_font_size_override("font_size", 22)
	_name.add_theme_color_override("font_color", Color(1, 0.97, 0.9))
	_name.add_theme_color_override("caret_color", GOLD)
	var field := StyleBoxFlat.new()
	field.bg_color = Color(0.08, 0.05, 0.03, 0.8)
	field.set_corner_radius_all(8)
	field.border_color = GOLD
	field.set_border_width_all(2)
	field.set_content_margin_all(8)
	_name.add_theme_stylebox_override("normal", field)
	_name.add_theme_stylebox_override("focus", field)
	_entry.add_child(_name)
	_save = _button("SAVE", true)
	_save.pressed.connect(_submit)
	_entry.add_child(_save)
	_skip = _button("SKIP", false)
	_skip.pressed.connect(_skip_entry)
	_entry.add_child(_skip)

	_status = _label("", 17, CREAM)
	_status.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(_status)

	_table = GridContainer.new()
	_table.columns = 4
	_table.add_theme_constant_override("h_separation", 28)
	_table.add_theme_constant_override("v_separation", 2)
	_table.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_table.visible = false
	box.add_child(_table)


## Under the game-over message, scaled down in small windows.
func _fit() -> void:
	var size := get_viewport().get_visible_rect().size
	var s := clampf(minf(size.x / 1100.0, size.y / 1000.0), 0.55, 1.0)
	_panel.scale = Vector2(s, s)
	_panel.custom_minimum_size = Vector2(560, 0)
	_panel.position = Vector2(size.x * 0.5 - 280.0 * s, size.y * 0.5 + 24.0 * s)


func _label(text: String, size: int, color: Color) -> Label:
	var l: Label = hud._label(text, size, color)
	l.label_settings.outline_size = maxi(3, size / 8)
	l.label_settings.shadow_size = 0
	return l


func _cell(text: String, size: int, color: Color, right: bool) -> void:
	var l := _label(text, size, color)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT if right else HORIZONTAL_ALIGNMENT_LEFT
	if not right:
		l.custom_minimum_size = Vector2(190, 0)
	_table.add_child(l)


func _button(text: String, primary: bool) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(96, 44)
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_override("font", hud._font)
	b.add_theme_font_size_override("font_size", 18)
	var fg := Color(0.12, 0.06, 0.03) if primary else Color(1, 0.93, 0.8)
	for s in ["font_color", "font_hover_color", "font_pressed_color"]:
		b.add_theme_color_override(s, fg)
	for state in ["normal", "hover", "pressed", "disabled"]:
		var st := StyleBoxFlat.new()
		st.bg_color = GOLD if primary else Color(1, 1, 1, 0.12)
		if state == "hover":
			st.bg_color = st.bg_color.lightened(0.15)
		elif state == "disabled":
			st.bg_color.a *= 0.4
		st.set_corner_radius_all(8)
		b.add_theme_stylebox_override(state, st)
	return b
