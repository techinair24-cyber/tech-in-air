from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import math

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "Public"
GAMING = PUBLIC / "Images" / "gaming"

STYLES = [
    ("battle-royale", "Battle Royale"), ("open-world", "Open World"),
    ("racing", "Racing"), ("horror", "Horror"), ("survival", "Survival"),
    ("action", "Action"), ("esports", "Esports"), ("live-stream", "Live Stream"),
    ("giveaway", "Giveaway"), ("cinematic", "Cinematic"),
    ("funny-gaming", "Funny Gaming"), ("minimal-gaming", "Minimal Gaming"),
    ("neon-gaming", "Neon Gaming"), ("professional-creator", "Professional Creator")
]

def font(size, bold=False):
    paths = ["C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf"] if bold else ["C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf"]
    for path in paths:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()

def save_webp(image, path, quality=86):
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", quality=quality, method=6)

def gaming_scene(size, title, subtitle, seed, variant="cover"):
    w, h = size
    palettes = [
        ("#07111f", "#14d9ff", "#ffb703"),
        ("#17072b", "#a855f7", "#22d3ee"),
        ("#21070c", "#ef4444", "#facc15"),
        ("#09130d", "#22c55e", "#eab308"),
        ("#111827", "#f97316", "#fb7185"),
        ("#0f172a", "#38bdf8", "#c084fc"),
    ]
    base, accent, second = palettes[seed % len(palettes)]
    image = Image.new("RGB", size, base)
    draw = ImageDraw.Draw(image)
    for i in range(18):
        x = (i * 137 + seed * 71) % w
        y = (i * 89 + seed * 43) % h
        r = 3 + (i + seed) % 9
        draw.ellipse((x-r, y-r, x+r, y+r), fill=accent if i % 2 else second)
    cx, cy = int(w * (0.24 + (seed % 3) * 0.04)), int(h * 0.48)
    if variant == "horror":
        draw.ellipse((cx-95, cy-120, cx+95, cy+80), outline=second, width=12)
        draw.arc((cx-65, cy-50, cx+65, cy+50), 20, 160, fill=accent, width=8)
    elif variant == "racing":
        draw.polygon([(cx-120, cy+75), (cx-55, cy-75), (cx+125, cy+75)], outline=accent)
        draw.rectangle((cx-130, cy+75, cx+130, cy+105), outline=second, width=8)
    else:
        draw.polygon([(cx-120, cy+100), (cx, cy-150), (cx+120, cy+100)], outline=accent, width=10)
        for i in range(3):
            draw.ellipse((cx-145+i*145, cy-20+i*25, cx-60+i*145, cy+65+i*25), outline=second, width=6)
    draw.rectangle((int(w*.08), int(h*.08), int(w*.92), int(h*.92)), outline=second, width=max(2, int(w/600)))
    title_font = font(max(28, int(w*.065)), True)
    sub_font = font(max(18, int(w*.027)), True)
    draw.text((int(w*.40), int(h*.28)), title.upper(), font=title_font, fill="#ffffff")
    draw.text((int(w*.40), int(h*.43)), subtitle.upper(), font=sub_font, fill=second)
    return image

def generate_covers():
    covers = {
        "gaming-thumbnail": ("GAMING THUMBNAIL", "CINEMATIC COVER"),
        "gaming-thumbnail-with-photo": ("YOUR PHOTO", "PERSONALIZED THUMBNAIL"),
        "youtube-gaming-thumbnail": ("YOUTUBE GAMING", "1280 × 720"),
        "live-stream-thumbnail": ("LIVE STREAM", "LIVE GAMING"),
        "shorts-reels-thumbnail": ("SHORTS / REELS", "1080 × 1920"),
        "gaming-channel-logo": ("GAMING LOGO", "ORIGINAL EMBLEM"),
        "youtube-gaming-banner": ("CHANNEL BANNER", "2560 × 1440"),
        "gaming-profile-picture": ("PROFILE PICTURE", "1 × 1"),
        "stream-overlay": ("STREAM OVERLAY", "PRO STREAM"),
        "starting-soon-screen": ("STARTING SOON", "LIVE SCREEN"),
        "be-right-back-screen": ("BE RIGHT BACK", "LIVE SCREEN"),
        "stream-ending-screen": ("STREAM ENDING", "THANK YOU"),
        "gaming-giveaway-poster": ("GIVEAWAY", "COMMUNITY POST"),
        "gaming-tournament-poster": ("TOURNAMENT", "ESPORTS POSTER"),
        "gaming-team-logo": ("TEAM LOGO", "ESPORTS EMBLEM"),
        "gaming-social-media-poster": ("SOCIAL MEDIA", "CREATOR POST"),
        "gaming-branding-pack": ("BRANDING PACK", "COMPLETE KIT"),
    }
    out = GAMING / "covers"
    for index, (name, (title, subtitle)) in enumerate(covers.items()):
        image = gaming_scene((1200, 900), title, subtitle, index)
        save_webp(image, out / f"{name}.webp")

def generate_samples():
    out = GAMING / "samples"
    for style_index, (style_id, style_name) in enumerate(STYLES):
        for design_index in range(10):
            seed = style_index * 10 + design_index
            variant = "racing" if style_id == "racing" else "horror" if style_id == "horror" else "cinematic"
            title = f"{style_name} {design_index + 1}"
            image = gaming_scene((1280, 720), title, "ORIGINAL FICTIONAL SCENE", seed, variant)
            save_webp(image, out / f"{style_id}-{design_index+1:02d}.webp", 82)

def generate_resume_covers():
    out = PUBLIC / "Images" / "store" / "career"
    covers = [
        ("fresher-resume", "FRESHER RESUME", "Clean Modern CV"),
        ("complete-career-package", "COMPLETE CAREER", "Resume · Cover Letter · LinkedIn"),
        ("linkedin-profile", "LINKEDIN PROFILE", "Headline · Summary · Setup"),
        ("resume-review-update", "RESUME REVIEW", "Update · Convert · Optimize"),
    ]
    for index, (name, title, subtitle) in enumerate(covers):
        image = gaming_scene((1200, 900), title, subtitle, 20 + index)
        save_webp(image, out / f"{name}.webp")

if __name__ == "__main__":
    generate_covers()
    generate_samples()
    generate_resume_covers()
