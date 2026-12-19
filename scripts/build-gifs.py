"""Encode the approved transparent sprite art into GIF and WebP loops.

Requires Pillow. Run from any directory; output files are written to assets/.
"""
import argparse
from math import cos, pi, radians, sin
from pathlib import Path
from statistics import median
import json
from PIL import Image

ASSETS = Path(__file__).resolve().parent.parent / 'assets'
SIZE = (320, 492)
RESAMPLE = Image.Resampling.LANCZOS


def alpha_bounds(image):
    return image.getchannel('A').point(lambda opacity: 255 if opacity >= 128 else 0).getbbox()


def head_width(image):
    cropped = image.crop(alpha_bounds(image))
    head = alpha_bounds(cropped.crop((0, 0, cropped.width, round(cropped.height * .38))))
    return head[2] - head[0]


def position(image, scale=1.0, width_scale=1.0):
    bounds = alpha_bounds(image)
    cropped = image.crop(bounds)
    width = round(cropped.width * scale * width_scale)
    height = round(cropped.height * scale)
    sprite = cropped.resize((width, height), RESAMPLE)
    canvas = Image.new('RGBA', SIZE)
    # Keep the torso and head centered together while allowing a natural
    # small head sway relative to the shoulders during each step.
    head = alpha_bounds(cropped.crop((0, 0, cropped.width, round(cropped.height * .35))))
    torso = alpha_bounds(cropped.crop((0, round(cropped.height * .42),
                                       cropped.width, round(cropped.height * .62))))
    center = (head[0] + head[2] + torso[0] + torso[2]) / 4
    left = round(SIZE[0] / 2 - center * scale * width_scale)
    left = max(0, min(left, SIZE[0] - width))
    canvas.alpha_composite(sprite, (left, SIZE[1] - 24 - height))
    return canvas


def shared_palette(frames):
    # A shared palette prevents colors flickering between frames. GIF reserves
    # a single palette index for transparency, so use 255 opaque colors.
    palette_sheet = Image.new('RGB', (SIZE[0], SIZE[1] * len(frames)))
    for index, frame in enumerate(frames):
        palette_sheet.paste(frame.convert('RGB'), (0, index * SIZE[1]))
    return palette_sheet.quantize(colors=255, method=Image.Quantize.MEDIANCUT)


def encode(frames, output, duration, palette):
    colors = palette.getpalette()[:765] + [0, 0, 0]
    converted = []
    for frame in frames:
        indexed = frame.convert('RGB').quantize(palette=palette, dither=Image.Dither.NONE)
        indexed.putpalette(colors)
        mask = frame.getchannel('A').point(lambda opacity: 255 if opacity < 128 else 0)
        indexed.paste(255, mask=mask)
        indexed.info['transparency'] = 255
        converted.append(indexed)
    temporary = output.with_suffix('.gif.tmp')
    converted[0].save(temporary, format='GIF', save_all=True, append_images=converted[1:], duration=duration,
                      loop=0, transparency=255, disposal=2, optimize=False)
    temporary.replace(output)


def encode_webp(frames, output, duration):
    cleaned = []
    for source in frames:
        frame = source.copy()
        frame.putalpha(frame.getchannel('A').point(lambda a: a if a >= 128 else 0))
        cleaned.append(frame)
    temporary = output.with_suffix('.webp.tmp')
    cleaned[0].save(temporary, format='WEBP', save_all=True, append_images=cleaned[1:],
                    duration=duration, loop=0, lossless=True, method=4)
    temporary.replace(output)


def action_poses(atlas, row, edges, target_head_width):
    width, height = atlas.size
    row_height = height / 4
    poses = []
    # Column zero is a standing reference. The action poses start slightly
    # lower in their rows; crop the small gap to avoid neighboring row edges.
    for column in range(1, 4):
        poses.append(atlas.crop((round(edges[column] * width), round((row + .05) * row_height),
                                 round(edges[column + 1] * width), min(height, round((row + 1.02) * row_height)))))
    widest = max(alpha_bounds(pose)[2] - alpha_bounds(pose)[0] for pose in poses)
    scale = min(target_head_width / median(head_width(pose) for pose in poses), 302 / widest)
    return [position(pose, scale) for pose in poses]


def sleep_cycle(pose, count=32):
    # A continuous breath and tiny body sway from one drawing avoids the
    # discontinuities of swapping independently drawn sleeping poses.
    left, _, right, bottom = alpha_bounds(pose)
    pivot_x, pivot_y = (left + right) / 2, bottom
    frames = []
    for index in range(count):
        phase = 2 * pi * index / count
        breath = (1 - cos(phase)) / 2
        scale_x, scale_y = 1 + .006 * breath, 1 - .016 * breath
        angle = radians(.35 * sin(phase))
        a, b = cos(angle) / scale_x, sin(angle) / scale_x
        d, e = -sin(angle) / scale_y, cos(angle) / scale_y
        transform = (a, b, pivot_x - a * pivot_x - b * pivot_y,
                     d, e, pivot_y - d * pivot_x - e * pivot_y)
        frames.append(pose.transform(SIZE, Image.Transform.AFFINE, transform,
                                     resample=Image.Resampling.BICUBIC))
    return frames


def update_manifest():
    file = ASSETS / 'pet.json'
    manifest = json.loads(file.read_text())
    formats = {'idle': 'gif', 'walk': 'webp', 'sleep': 'gif', 'gaming': 'webp'}
    for skin in manifest['skins']:
        if skin['id'] not in {'a', 'b', 'c', 'd'}:
            continue
        animations = skin.setdefault('animations', {})
        hit_areas = skin.setdefault('hitAreas', {})
        for state, extension in formats.items():
            filename = f"{skin['id']}-{state}.{extension}"
            image = Image.open(ASSETS / filename)
            boxes = []
            for index in range(image.n_frames):
                image.seek(index)
                boxes.append(alpha_bounds(image.convert('RGBA')))
            animations[state] = filename
            hit_areas[state] = [min(box[0] for box in boxes), min(box[1] for box in boxes),
                                max(box[2] for box in boxes), max(box[3] for box in boxes)]
    temporary = file.with_suffix('.json.tmp')
    temporary.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    temporary.replace(file)


def main(sleep_only=False):
    atlas = Image.open(ASSETS / 'motion-atlas.png').convert('RGBA')
    sleep_atlas = Image.open(ASSETS / 'sleep-atlas.png').convert('RGBA')
    gaming_atlas = None if sleep_only else Image.open(ASSETS / 'gaming-atlas.png').convert('RGBA')
    width, height = atlas.size
    for row, skin in enumerate('abcd'):
        poses = []
        for column in range(5):
            cell = atlas.crop((round(column * width / 5), round(row * height / 4),
                               round((column + 1) * width / 5), round((row + 1) * height / 4)))
            poses.append(cell)
        tallest = max(alpha_bounds(pose)[3] - alpha_bounds(pose)[1] for pose in poses)
        widest = max(alpha_bounds(pose)[2] - alpha_bounds(pose)[0] for pose in poses)
        scale = min(448 / tallest, 300 / widest)
        standing = poses[0]
        walk = [position(pose, scale) for pose in poses[1:]]
        target_head = head_width(standing) * scale
        sleep_poses = action_poses(sleep_atlas, row, [0, .25, .5, .75, 1], target_head)
        sleep = sleep_cycle(sleep_poses[0])
        idle = []
        for index in range(12):
            breath = (1 - cos(index * 2 * pi / 12)) / 2
            idle.append(position(standing, scale * (1 - 0.008 * breath), 1 + 0.012 * breath))

        encode(sleep, ASSETS / f'{skin}-sleep.gif', 90, shared_palette(idle + sleep))
        if sleep_only:
            continue

        gaming = action_poses(gaming_atlas, row, [0, .28, .5, .70, 1], target_head)
        palette = shared_palette(idle + walk)
        encode(idle, ASSETS / f'{skin}-idle.gif', 220, palette)
        encode_webp(walk, ASSETS / f'{skin}-walk.webp', [140, 110, 140, 110])
        encode_webp(gaming, ASSETS / f'{skin}-gaming.webp', [320, 380, 260])
        still = ASSETS / f'{skin}-stand.png'
        temporary = still.with_suffix('.png.tmp')
        idle[0].save(temporary, format='PNG')
        temporary.replace(still)
    update_manifest()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sleep-only', action='store_true', help='Regenerate only sleeping GIFs.')
    main(parser.parse_args().sleep_only)
