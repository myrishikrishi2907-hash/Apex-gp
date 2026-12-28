export const FIXED_PYTHON_SCRIPT = `import tkinter as tk
import math
import time
import platform

try:
    import winsound
    HAS_SOUND = True
except ImportError:
    HAS_SOUND = False

WIDTH, HEIGHT = 1000, 650
FOV = 520.0
CAMERA_HEIGHT = 4.2
CAMERA_DIST = 11.0


class F1Game3D:
    def __init__(self, root):
        self.root = root
        self.root.title("Pure Python 3D F1 Game")
        self.canvas = tk.Canvas(
            root, width=WIDTH, height=HEIGHT, bg="#87CEEB", highlightthickness=0
        )
        self.canvas.pack()

        # Track Waypoints (X, Z)
        self.track_pts = [
            (0.0, 0.0),
            (0.0, 140.0),
            (60.0, 220.0),
            (180.0, 220.0),
            (240.0, 140.0),
            (240.0, -60.0),
            (180.0, -140.0),
            (60.0, -140.0),
            (0.0, -60.0),
        ]

        # Player State
        self.px = 0.0
        self.pz = 0.0
        self.p_angle = 0.0
        self.speed = 0.0
        self.max_speed = 68.0
        self.tyre_wear = 100.0
        self.drs_available = False
        self.drs_active = False
        self.in_pit = False
        self.pit_timer = 0.0
        self.lap = 1
        self.sector_passed = False
        self.warned_tyres = False

        # Start Lights State
        self.race_started = False
        self.light_timer = 0.0
        self.lights_lit = 0

        # Radio State
        self.radio_msg = "Wait for the 5 red lights..."

        # AI Rivals
        self.rivals = [
            {"x": -4.5, "z": -10.0, "angle": 0.0, "wp": 1, "speed": 50.0, "color": "#005AFF"},
            {"x": 4.5,  "z": -18.0, "angle": 0.0, "wp": 1, "speed": 48.0, "color": "#FF8000"},
            {"x": -4.5, "z": -26.0, "angle": 0.0, "wp": 1, "speed": 46.5, "color": "#00D2BE"},
        ]

        # Controls
        self.keys = set()
        self.root.bind("<KeyPress>", self.on_key_down)
        self.root.bind("<KeyRelease>", self.on_key_up)
        self.canvas.focus_set()

        self.last_time = time.time()
        self.loop()

    def beep(self, freq, dur_ms):
        if HAS_SOUND and platform.system() == "Windows":
            try:
                winsound.Beep(freq, dur_ms)
            except Exception:
                pass

    def trigger_radio(self, msg, beep_freq=950):
        self.radio_msg = msg
        self.beep(beep_freq, 80)

    def on_key_down(self, event):
        k = event.keysym.lower()
        self.keys.add(k)
        if k == "e" and self.drs_available and not self.in_pit:
            self.drs_active = not self.drs_active
            if self.drs_active:
                self.trigger_radio("DRS enabled! Rear flap open.", 1200)
            else:
                self.trigger_radio("DRS closed.", 700)

    def on_key_up(self, event):
        k = event.keysym.lower()
        self.keys.discard(k)

    def project(self, wx, wy, wz, cam_x, cam_y, cam_z, cam_sin, cam_cos):
        dx = wx - cam_x
        dy = wy - cam_y
        dz = wz - cam_z

        rx = dx * cam_cos - dz * cam_sin
        rz = dx * cam_sin + dz * cam_cos

        if rz <= 0.5:
            return None

        scale = FOV / rz
        sx = WIDTH / 2 + rx * scale
        sy = HEIGHT / 2 - dy * scale
        return (sx, sy, rz)

    def draw_3d_quad(self, pts_3d, fill, outline="", cam_params=None):
        projected = []
        for x, y, z in pts_3d:
            p = self.project(x, y, z, *cam_params)
            if p is None:
                return
            projected.append((p[0], p[1]))
        self.canvas.create_polygon(projected, fill=fill, outline=outline)

    def draw_f1_car(self, cx, cz, angle, body_color, drs_open, cam_params):
        sin_a = math.sin(angle)
        cos_a = math.cos(angle)

        def local_to_world(lx, ly, lz):
            wx = cx + lx * cos_a + lz * sin_a
            wz = cz - lx * sin_a + lz * cos_a
            return (wx, ly, wz)

        chassis = [
            local_to_world(-1.1, 0.5, -2.5),
            local_to_world(1.1, 0.5, -2.5),
            local_to_world(0.8, 0.5, 2.6),
            local_to_world(-0.8, 0.5, 2.6),
        ]
        self.draw_3d_quad(chassis, body_color, "#111111", cam_params)

        f_wing = [
            local_to_world(-1.6, 0.25, 2.2),
            local_to_world(1.6, 0.25, 2.2),
            local_to_world(1.6, 0.25, 2.9),
            local_to_world(-1.6, 0.25, 2.9),
        ]
        self.draw_3d_quad(f_wing, "#222222", "", cam_params)

        halo = [
            local_to_world(-0.45, 0.95, -0.5),
            local_to_world(0.45, 0.95, -0.5),
            local_to_world(0.45, 0.95, 0.7),
            local_to_world(-0.45, 0.95, 0.7),
        ]
        self.draw_3d_quad(halo, "#111111", "", cam_params)

        flap_h = 1.45 if drs_open else 1.15
        flap_col = "#00FF66" if drs_open else "#FFFFFF"
        r_wing = [
            local_to_world(-1.3, flap_h, -2.6),
            local_to_world(1.3, flap_h, -2.6),
            local_to_world(1.3, 1.15, -2.0),
            local_to_world(-1.3, 1.15, -2.0),
        ]
        self.draw_3d_quad(r_wing, flap_col, "#111111", cam_params)

    def loop(self):
        now = time.time()
        dt = min(now - self.last_time, 0.05)
        self.last_time = now

        # 1. START LIGHTS SEQUENCE
        if not self.race_started:
            self.light_timer += dt
            if self.lights_lit < 5 and self.light_timer >= (self.lights_lit + 1) * 0.9:
                self.lights_lit += 1
                self.beep(600, 100)
            elif self.lights_lit == 5 and self.light_timer >= 5.8:
                self.lights_lit = 0
                self.race_started = True
                self.trigger_radio("LIGHTS OUT AND AWAY WE GO!", 1100)
        else:
            # 2. PIT STOP LOGIC (Pit box at X = -18, Z = 20)
            dist_pit = math.hypot(self.px - (-18.0), self.pz - 20.0)
            if dist_pit < 6.5 and self.speed < 18.0 and not self.in_pit and self.tyre_wear < 92.0:
                self.in_pit = True
                self.pit_timer = 2.4
                self.speed = 0.0
                self.drs_active = False
                self.trigger_radio("Box, box! Hold brakes, fitting fresh softs...", 750)

            if self.in_pit:
                self.pit_timer -= dt
                if self.pit_timer <= 0:
                    self.in_pit = False
                    self.tyre_wear = 100.0
                    self.warned_tyres = False
                    self.trigger_radio("Tyres fitted! Go, go, go!", 1150)
            else:
                # 3. DRIVING & STEERING PHYSICS
                throttle = ("w" in self.keys) or ("up" in self.keys)
                brake = ("s" in self.keys) or ("down" in self.keys)
                steer = (1 if ("d" in self.keys or "right" in self.keys) else 0) - (
                    1 if ("a" in self.keys or "left" in self.keys) else 0
                )

                grip = 0.65 if self.tyre_wear < 30.0 else 1.0
                top_spd = (self.max_speed + (16.0 if self.drs_active else 0.0)) * grip

                if throttle:
                    self.speed += (top_spd - self.speed) * dt * 1.4
                elif brake:
                    self.speed += (-15.0 - self.speed) * dt * 3.0
                    if self.drs_active:
                        self.drs_active = False
                else:
                    self.speed *= (1.0 - dt * 0.85)

                if abs(self.speed) > 1.0:
                    self.p_angle += steer * 1.65 * dt * (1 if self.speed > 0 else -1)

                self.px += math.sin(self.p_angle) * self.speed * dt
                self.pz += math.cos(self.p_angle) * self.speed * dt

                # 4. TYRE WEAR
                if abs(self.speed) > 5.0:
                    self.tyre_wear = max(0.0, self.tyre_wear - dt * 1.6)
                    if self.tyre_wear < 30.0 and not self.warned_tyres:
                        self.warned_tyres = True
                        self.trigger_radio("Tyres are degrading! Box this lap.", 650)

                # 5. DRS ZONE (Back straight X > 210)
                if self.px > 210.0 and -30.0 < self.pz < 160.0:
                    if not self.drs_available:
                        self.drs_available = True
                        self.trigger_radio("DRS zone active! Press E to open flap.", 1050)
                else:
                    if self.drs_available or self.drs_active:
                        self.drs_available = False
                        self.drs_active = False

                # 6. LAP TRACKING
                if self.px > 210.0:
                    self.sector_passed = True
                if self.sector_passed and math.hypot(self.px, self.pz - 12.0) < 15.0:
                    self.sector_passed = False
                    self.lap += 1
                    self.trigger_radio(f"Lap {self.lap} started. Keep pushing!", 1000)

            # 7. AI RIVALS
            for r in self.rivals:
                tx, tz = self.track_pts[r["wp"]]
                dx, dz = tx - r["x"], tz - r["z"]
                target_ang = math.atan2(dx, dz)
                diff = (target_ang - r["angle"] + math.pi) % (2 * math.pi) - math.pi
                r["angle"] += diff * dt * 4.2
                r["x"] += math.sin(r["angle"]) * r["speed"] * dt
                r["z"] += math.cos(r["angle"]) * r["speed"] * dt
                if math.hypot(dx, dz) < 18.0:
                    r["wp"] = (r["wp"] + 1) % len(self.track_pts)

        # --- RENDER 3D SCENE ---
        self.canvas.delete("all")

        # Grass Horizon
        self.canvas.create_rectangle(0, HEIGHT // 2, WIDTH, HEIGHT, fill="#2E8B57", outline="")

        # Chase Camera Setup
        cam_x = self.px - math.sin(self.p_angle) * CAMERA_DIST
        cam_z = self.pz - math.cos(self.p_angle) * CAMERA_DIST
        cam_sin = math.sin(self.p_angle)
        cam_cos = math.cos(self.p_angle)
        cam_params = (cam_x, CAMERA_HEIGHT, cam_z, cam_sin, cam_cos)

        # Draw Track Segments & Kerbs
        road_half_w = 11.0
        kerb_half_w = 12.2
        for i in range(len(self.track_pts)):
            x1, z1 = self.track_pts[i]
            x2, z2 = self.track_pts[(i + 1) % len(self.track_pts)]
            ang = math.atan2(x2 - x1, z2 - z1)
            nx, nz = math.cos(ang), -math.sin(ang)
            k_col = "#E10600" if i % 2 == 0 else "#FFFFFF"
            self.draw_3d_quad(
                [
                    (x1 - nx * kerb_half_w, 0.0, z1 - nz * kerb_half_w),
                    (x1 + nx * kerb_half_w, 0.0, z1 + nz * kerb_half_w),
                    (x2 + nx * kerb_half_w, 0.0, z2 + nz * kerb_half_w),
                    (x2 - nx * kerb_half_w, 0.0, z2 - nz * kerb_half_w),
                ],
                k_col,
                "",
                cam_params,
            )
            self.draw_3d_quad(
                [
                    (x1 - nx * road_half_w, 0.02, z1 - nz * road_half_w),
                    (x1 + nx * road_half_w, 0.02, z1 + nz * road_half_w),
                    (x2 + nx * road_half_w, 0.02, z2 + nz * road_half_w),
                    (x2 - nx * road_half_w, 0.02, z2 - nz * road_half_w),
                ],
                "#383838",
                "",
                cam_params,
            )

        # Start/Finish Line
        self.draw_3d_quad(
            [(-11, 0.04, 11), (11, 0.04, 11), (11, 0.04, 13.5), (-11, 0.04, 13.5)],
            "#FFFFFF",
            "",
            cam_params,
        )

        # DRS Detection Line (Back straight)
        self.draw_3d_quad(
            [(229, 0.04, 90), (251, 0.04, 90), (251, 0.04, 93), (229, 0.04, 93)],
            "#00FF44",
            "",
            cam_params,
        )

        # Pit Lane & Yellow Pit Box
        self.draw_3d_quad(
            [(-22, 0.01, -15), (-14, 0.01, -15), (-14, 0.01, 55), (-22, 0.01, 55)],
            "#555555",
            "",
            cam_params,
        )
        self.draw_3d_quad(
            [(-21, 0.04, 15), (-15, 0.04, 15), (-15, 0.04, 25), (-21, 0.04, 25)],
            "#FFD700",
            "#111111",
            cam_params,
        )

        # Draw AI Rivals (sorted back-to-front)
        sorted_rivals = sorted(
            self.rivals,
            key=lambda r: math.hypot(r["x"] - cam_x, r["z"] - cam_z),
            reverse=True,
        )
        for r in sorted_rivals:
            self.draw_f1_car(r["x"], r["z"], r["angle"], r["color"], False, cam_params)

        # Draw Player Car
        self.draw_f1_car(self.px, self.pz, self.p_angle, "#E10600", self.drs_active, cam_params)

        # --- HUD & START LIGHTS OVERLAY ---
        self.canvas.create_rectangle(15, 15, 255, 145, fill="#111111", outline="#E10600", width=2)
        spd_text = f"PIT: {self.pit_timer:.1f}s" if self.in_pit else f"{int(abs(self.speed) * 5.2)} KM/H"
        self.canvas.create_text(30, 38, anchor="w", text=spd_text, fill="white", font=("Consolas", 20, "bold"))
        self.canvas.create_text(30, 68, anchor="w", text=f"LAP: {self.lap} / 3", fill="white", font=("Consolas", 13))
        tyre_col = "#00FF66" if self.tyre_wear > 50 else ("#FFD700" if self.tyre_wear > 30 else "#FF3333")
        self.canvas.create_text(
            30, 94, anchor="w", text=f"TYRES: {int(self.tyre_wear)}% (SOFT)", fill=tyre_col, font=("Consolas", 13, "bold")
        )
        drs_txt = "DRS: OPEN" if self.drs_active else ("DRS: READY [E]" if self.drs_available else "DRS: LOCKED")
        drs_col = "#00FF66" if (self.drs_available or self.drs_active) else "#888888"
        self.canvas.create_text(30, 120, anchor="w", text=drs_txt, fill=drs_col, font=("Consolas", 13, "bold"))

        # Top-Center Engineer Radio
        self.canvas.create_rectangle(290, 15, 760, 62, fill="#14141C", outline="#FFD700", width=2)
        self.canvas.create_text(525, 38, text=f"RADIO: {self.radio_msg}", fill="#FFD700", font=("Consolas", 11, "bold"))

        # 5 Red Start Lights Gantry UI
        if not self.race_started:
            self.canvas.create_rectangle(370, 75, 680, 130, fill="#111111", outline="#444444", width=2)
            for i in range(5):
                lx = 405 + i * 60
                col = "#FF0000" if i < self.lights_lit else "#330000"
                self.canvas.create_oval(lx - 18, 84, lx + 18, 120, fill=col, outline="#222222")

        # Bottom Controls Bar
        self.canvas.create_rectangle(15, HEIGHT - 40, WIDTH - 15, HEIGHT - 10, fill="#111111", outline="")
        self.canvas.create_text(
            WIDTH // 2,
            HEIGHT - 25,
            text="W/Up: Throttle | S/Down: Brake | A/D or Left/Right: Steer | E: Toggle DRS | Yellow Box: Slow down to Pit",
            fill="#CCCCCC",
            font=("Consolas", 10),
        )

        self.root.after(16, self.loop)


if __name__ == "__main__":
    root = tk.Tk()
    app = F1Game3D(root)
    root.mainloop()
`;
