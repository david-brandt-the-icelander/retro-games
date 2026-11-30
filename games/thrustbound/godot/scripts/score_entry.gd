extends Control
## The name entry on the game-over screen, for the shared high-score table: a name field with Save and
## Skip. Enter or Save (or the gamepad's A) saves; Esc or Skip (or the gamepad's B) skips. Drawn in the
## HUD's font and colours; the HUD draws the rest of the game-over screen around it.

signal saved(name: String)
signal skipped

const FIELD := Rect2(440, 318, 400, 50)

var font: Font
var field: LineEdit
var save_btn: Button
var skip_btn: Button


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	size = Vector2(1280, 720)
	visible = false
	field = LineEdit.new()
	field.max_length = 24
	field.placeholder_text = "Your name"
	field.alignment = HORIZONTAL_ALIGNMENT_CENTER
	field.position = FIELD.position
	field.size = FIELD.size
	field.add_theme_font_size_override("font_size", 26)
	field.add_theme_color_override("font_color", Color(0.95, 0.97, 1.0))
	field.add_theme_color_override("font_placeholder_color", Color(0.45, 0.55, 0.7))
	field.add_theme_color_override("caret_color", Color(1.0, 0.85, 0.45))
	field.add_theme_stylebox_override("normal", _box(Color(0.02, 0.03, 0.1, 0.85), Color(0.4, 0.6, 0.9)))
	field.add_theme_stylebox_override("focus", _box(Color(0, 0, 0, 0), Color(1.0, 0.85, 0.45)))
	field.text_submitted.connect(func(_t: String) -> void: _save())
	add_child(field)
	save_btn = _button("SAVE", Rect2(FIELD.position.x, 380, 190, 42), Color(1.0, 0.85, 0.45))
	save_btn.pressed.connect(_save)
	skip_btn = _button("SKIP", Rect2(FIELD.end.x - 190, 380, 190, 42), Color(0.55, 0.7, 0.9))
	skip_btn.pressed.connect(_skip)


func set_font(f: Font) -> void:
	font = f
	for c in [field, save_btn, skip_btn]:
		c.add_theme_font_override("font", f)


func open(name: String) -> void:
	field.text = name
	visible = true
	field.grab_focus()
	field.caret_column = field.text.length()
	field.select_all()


func close() -> void:
	visible = false
	field.release_focus()


func _input(event: InputEvent) -> void:
	if not visible:
		return
	var cancel := event.is_action_pressed("ui_cancel")
	var joy := event as InputEventJoypadButton
	if joy != null and joy.pressed:
		if joy.button_index == JOY_BUTTON_A or joy.button_index == JOY_BUTTON_START:
			_save()
			get_viewport().set_input_as_handled()
			return
		cancel = cancel or joy.button_index == JOY_BUTTON_B
	if cancel:
		_skip()
		get_viewport().set_input_as_handled()


func _save() -> void:
	if not visible:
		return
	close()
	saved.emit(field.text)


func _skip() -> void:
	if not visible:
		return
	close()
	skipped.emit()


func _button(label: String, r: Rect2, col: Color) -> Button:
	var b := Button.new()
	b.text = label
	b.position = r.position
	b.size = r.size
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size", 18)
	for s in ["font_color", "font_hover_color", "font_pressed_color"]:
		b.add_theme_color_override(s, col)
	b.add_theme_stylebox_override("normal", _box(Color(0.02, 0.03, 0.1, 0.7), col * Color(1, 1, 1, 0.6)))
	b.add_theme_stylebox_override("hover", _box(Color(0.06, 0.08, 0.2, 0.85), col))
	b.add_theme_stylebox_override("pressed", _box(Color(0.1, 0.12, 0.28, 0.9), col))
	add_child(b)
	return b


func _box(bg: Color, border: Color) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.border_color = border
	s.set_border_width_all(2)
	s.set_corner_radius_all(8)
	s.content_margin_left = 12
	s.content_margin_right = 12
	return s
