from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import math
import subprocess


ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "Public"
COVERS = PUBLIC / "invitation-covers"
DESIGNS = PUBLIC / "invitation-designs"
VIDEOS = PUBLIC / "invitation-videos"

PRODUCTS = [
    ("wedding-invitation", "Wedding Invitation", "wedding"),
    ("engagement-invitation", "Engagement Invitation", "wedding"),
    ("birthday-invitation", "Birthday Invitation", "birthday"),
    ("housewarming-invitation", "Housewarming Invitation", "house"),
    ("baptism-christening-invitation", "Baptism & Christening", "baptism"),
    ("wedding-anniversary-invitation", "Wedding Anniversary", "anniversary"),
    ("business-opening-invitation", "Business Opening", "business"),
    ("animated-video-invitation", "Animated Video Invitation", "video"),
    ("save-the-date", "Save the Date", "wedding"),
    ("wedding-reception", "Wedding Reception", "wedding"),
    ("haldi-ceremony", "Haldi Ceremony", "wedding"),
    ("mehndi-ceremony", "Mehndi Ceremony", "wedding"),
    ("sangeet-invitation", "Sangeet Invitation", "wedding"),
    ("bridal-shower", "Bridal Shower", "party"),
    ("baby-shower", "Baby Shower", "party"),
    ("naming-ceremony", "Naming Ceremony", "family"),
    ("cradle-ceremony", "Cradle Ceremony", "family"),
    ("first-holy-communion", "First Holy Communion", "religious"),
    ("confirmation-ceremony", "Confirmation Ceremony", "religious"),
    ("church-event", "Church Event", "religious"),
    ("prayer-meeting", "Prayer Meeting", "religious"),
    ("thanksgiving-ceremony", "Thanksgiving Ceremony", "religious"),
    ("puja-religious-ceremony", "Puja & Religious Ceremony", "religious"),
    ("nikah-invitation", "Nikah Invitation", "muslim"),
    ("walima-invitation", "Walima Invitation", "muslim"),
    ("festival-celebration", "Festival Celebration", "festival"),
    ("christmas-party", "Christmas Party", "festival"),
    ("new-year-party", "New Year Party", "party"),
    ("graduation-invitation", "Graduation Invitation", "education"),
    ("farewell-party", "Farewell Party", "party"),
    ("retirement-invitation", "Retirement Invitation", "family"),
    ("school-event", "School Event", "education"),
    ("college-event", "College Event", "education"),
    ("college-fest", "College Fest", "party"),
    ("corporate-event", "Corporate Event", "business"),
    ("conference-seminar", "Conference & Seminar", "business"),
    ("product-launch", "Product Launch", "business"),
    ("showroom-opening", "Shop & Showroom Opening", "business"),
    ("family-reunion", "Family Reunion", "family"),
    ("get-together", "Get-Together Invitation", "party"),
    ("dinner-party", "Dinner Party", "party"),
    ("surprise-party", "Surprise Party", "party"),
    ("achievement-celebration", "Achievement Celebration", "party"),
    ("memorial-remembrance", "Memorial & Remembrance", "family"),
    ("general-event", "General Event", "general"),
    ("fully-customized-invitation", "Fully Customized Invitation", "general"),
]

STYLES = [
    ("christian-traditional", "Christian Traditional"),
    ("hindu-traditional", "Hindu Traditional"),
    ("royal-luxury", "Royal Luxury"),
    ("modern-minimalist", "Modern Minimalist"),
    ("floral-editorial", "Floral Editorial"),
    ("pastel-soft", "Pastel Soft"),
    ("black-gold", "Black & Gold"),
    ("watercolor", "Watercolor"),
    ("nature-inspired", "Nature Inspired"),
    ("cinematic", "Cinematic"),
]

PALETTES = [
    ("#17324d", "#d9b86c", "#f7f2e8"),
    ("#5d2033", "#d6a76f", "#fff6ed"),
    ("#153d36", "#c8a96b", "#eff5ef"),
    ("#3a3155", "#c9a5d8", "#f7f4fa"),
    ("#2e4d62", "#edbd70", "#f2f7f6"),
    ("#704535", "#d99a75", "#fff4e8"),
]


def font(size, bold=False):
    candidates = [
        "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arial.ttf",
    ]
    if bold:
        candidates.insert(0, "C:/Windows/Fonts/segoeuib.ttf")
        candidates.insert(1, "C:/Windows/Fonts/arialbd.ttf")
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def fit_text(draw, text, box_width, start_size, bold=True):
    size = start_size
    while size > 18:
        f = font(size, bold)
        if draw.textbbox((0, 0), text, font=f)[2] <= box_width:
            return f
        size -= 1
    return font(18, bold)


def draw_motif(draw, kind, cx, cy, scale, ink, accent):
    if kind in ("wedding", "anniversary"):
        draw.ellipse((cx-70*scale, cy-90*scale, cx+70*scale, cy+50*scale), outline=accent, width=max(2, int(4*scale)))
        for sign in (-1, 1):
            x = cx + sign*28*scale
            draw.arc((x-22*scale, cy-30*scale, x+22*scale, cy+14*scale), 180, 350, fill=ink, width=max(2, int(3*scale)))
    elif kind in ("baptism", "religious", "muslim"):
        draw.line((cx, cy-70*scale, cx, cy+50*scale), fill=accent, width=max(3, int(7*scale)))
        draw.line((cx-50*scale, cy-10*scale, cx+50*scale, cy-10*scale), fill=accent, width=max(3, int(7*scale)))
        draw.ellipse((cx-82*scale, cy-88*scale, cx+82*scale, cy+76*scale), outline=accent, width=max(2, int(3*scale)))
    elif kind in ("house", "family"):
        draw.polygon([(cx-80*scale, cy-5*scale), (cx, cy-75*scale), (cx+80*scale, cy-5*scale)], outline=accent)
        draw.rectangle((cx-66*scale, cy-5*scale, cx+66*scale, cy+75*scale), outline=ink, width=max(2, int(4*scale)))
        draw.rectangle((cx-15*scale, cy+20*scale, cx+15*scale, cy+75*scale), fill=accent)
    elif kind in ("business", "education"):
        draw.rectangle((cx-78*scale, cy-55*scale, cx+78*scale, cy+70*scale), outline=accent, width=max(2, int(4*scale)))
        for i in range(4):
            y = cy-35*scale + i*24*scale
            draw.rectangle((cx-25*scale+i*11*scale, y, cx+15*scale+i*11*scale, y+12*scale), outline=ink, width=2)
    elif kind in ("birthday", "party", "festival"):
        for i in range(7):
            angle = i*math.pi*2/7
            x = cx + math.cos(angle)*90*scale
            y = cy + math.sin(angle)*90*scale
            r = 7*scale
            draw.ellipse((x-r, y-r, x+r, y+r), fill=accent if i%2 else ink)
        draw.polygon([(cx, cy-70*scale), (cx-42*scale, cy+45*scale), (cx+42*scale, cy+45*scale)], outline=accent)
        draw.line((cx, cy+45*scale, cx, cy+88*scale), fill=ink, width=max(2, int(3*scale)))
    elif kind == "video":
        draw.rounded_rectangle((cx-82*scale, cy-120*scale, cx+82*scale, cy+100*scale), radius=16*scale, outline=accent, width=max(2, int(5*scale)))
        draw.rounded_rectangle((cx-62*scale, cy-92*scale, cx+62*scale, cy+72*scale), radius=8*scale, fill=ink)
        draw.polygon([(cx-12*scale, cy-15*scale), (cx+35*scale, cy+10*scale), (cx-12*scale, cy+35*scale)], fill=accent)
    else:
        draw.ellipse((cx-78*scale, cy-78*scale, cx+78*scale, cy+78*scale), outline=accent, width=max(2, int(4*scale)))
        draw.line((cx-50*scale, cy+45*scale, cx+50*scale, cy+45*scale), fill=ink, width=max(2, int(3*scale)))


def render_base(size, title, occasion, style_index, style_name, portrait=True):
    width, height = (720, 960) if portrait else (1200, 900)
    ink, accent, paper = PALETTES[(style_index + len(title)) % len(PALETTES)]
    img = Image.new("RGB", (width, height), paper)
    draw = ImageDraw.Draw(img)

    for i in range(12):
        x = (i*137 + style_index*31) % width
        y = (i*83 + style_index*47) % height
        r = 3 + (i+style_index)%7
        draw.ellipse((x-r, y-r, x+r, y+r), fill=accent, outline=None)

    if portrait:
        margin = 42
        draw.rectangle((margin, margin, width-margin, height-margin), outline=ink, width=3)
        cx, cy = width//2, 265
        draw_motif(draw, occasion, cx, cy, 1.0, ink, accent)
        title_y = 470
        name_font = fit_text(draw, title, width-140, 38, True)
        title_box = draw.textbbox((0, 0), title, font=name_font)
        draw.text(((width-(title_box[2]-title_box[0]))//2, title_y), title, font=name_font, fill=ink)
        draw.line((150, title_y+72, width-150, title_y+72), fill=accent, width=3)
        style_font = font(22, True)
        style_text = style_name.upper()
        box = draw.textbbox((0, 0), style_text, font=style_font)
        draw.text(((width-(box[2]-box[0]))//2, title_y+112), style_text, font=style_font, fill=accent)
        detail_font = font(19)
        details = "FICTIONAL EVENT PREVIEW"
        box = draw.textbbox((0, 0), details, font=detail_font)
        draw.text(((width-(box[2]-box[0]))//2, height-150), details, font=detail_font, fill=ink)
    else:
        draw.rectangle((30, 30, width-30, height-30), outline=ink, width=3)
        draw_motif(draw, occasion, width*0.72, height*0.45, 1.25, ink, accent)
        name_font = fit_text(draw, title, width*0.50, 54, True)
        draw.text((70, 260), title, font=name_font, fill=ink)
        style_font = font(28, True)
        draw.text((70, 360), style_name.upper(), font=style_font, fill=accent)
        detail_font = font(24)
        draw.text((70, height-190), "FICTIONAL EVENT PREVIEW", font=detail_font, fill=ink)
    return img


def save_webp(img, path, quality=82):
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, "WEBP", quality=quality, method=6)


def generate_covers():
    COVERS.mkdir(parents=True, exist_ok=True)
    for index, (slug, name, kind) in enumerate(PRODUCTS):
        img = render_base((1200, 900), name, kind, index, "Premium Invitation", portrait=False)
        draw = ImageDraw.Draw(img)
        accent = PALETTES[index % len(PALETTES)][1]
        badge = "VIDEO INVITATION" if kind == "video" else "DIGITAL INVITATION"
        badge_font = font(22, True)
        box = draw.textbbox((0, 0), badge, font=badge_font)
        draw.rounded_rectangle((70, 70, 70+(box[2]-box[0])+38, 118), 16, fill=accent)
        draw.text((89, 80), badge, font=badge_font, fill="#ffffff")
        save_webp(img, COVERS / f"digital-{slug}.webp", 86)


def generate_designs():
    for product_index, (slug, name, kind) in enumerate(PRODUCTS):
        if slug == "animated-video-invitation":
            continue
        output = DESIGNS / f"digital-{slug}"
        output.mkdir(parents=True, exist_ok=True)
        for style_index, (style_id, style_name) in enumerate(STYLES):
            img = render_base((720, 960), name, kind, product_index*10+style_index, style_name, portrait=True)
            save_webp(img, output / f"{style_id}.webp", 78)


def generate_videos():
    VIDEOS.mkdir(parents=True, exist_ok=True)
    ffmpeg = Path(__import__("imageio_ffmpeg").get_ffmpeg_exe())
    for index, (style_id, style_name) in enumerate(STYLES):
        poster = render_base((720, 960), "Animated Video Invitation", "video", index, style_name, portrait=True)
        poster_path = VIDEOS / f"poster-{style_id}.webp"
        save_webp(poster, poster_path, 82)

        frames = VIDEOS / "_frames"
        frames.mkdir(parents=True, exist_ok=True)
        for frame in range(36):
            phase = frame / 35
            img = render_base((720, 960), "Animated Video Invitation", "video", index, style_name, portrait=True)
            overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
            od = ImageDraw.Draw(overlay)
            band_y = int(850 - 720*phase)
            od.rounded_rectangle((70, band_y, 650, band_y+45), 22, fill=(255, 255, 255, 190))
            od.rounded_rectangle((90, band_y+10, 90+(520*phase), band_y+35), 12, fill=(35, 123, 232, 220))
            img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
            img.save(frames / f"{index:02d}-{frame:03d}.png")

        output = VIDEOS / f"animated-{style_id}.mp4"
        subprocess.run([
            str(ffmpeg), "-y", "-framerate", "12",
            "-i", str(frames / f"{index:02d}-%03d.png"),
            "-c:v", "libx264", "-pix_fmt", "yuv420p",
            "-movflags", "+faststart", "-vf", "scale=720:960",
            str(output)
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

        for frame in frames.glob(f"{index:02d}-*.png"):
            frame.unlink()


if __name__ == "__main__":
    import sys
    try:
        import imageio_ffmpeg
    except Exception:
        sys.path.insert(0, str(ROOT / ".venv"))
    generate_covers()
    generate_designs()
    # FFmpeg is resolved directly by imageio_ffmpeg if that package is importable.
    try:
        import imageio_ffmpeg
        generate_videos()
    except Exception as exc:
        print(f"Video generation skipped: {exc}")
