-- Six example designs, public, with a skill and an agent file each. Safe to run again.

insert into public.designs
  (id, owner_id, project_id, title, summary, prompt, engine, kind, image_path,
   share_prompt, share_image, is_public, is_example)
values
  ('00000000-0000-4000-8000-000000000001', null, null,
   'Phone stand',
   'A desk stand that holds a phone at a fixed tilt, with a cable slot in the base.',
   'Make a phone stand for a desk. Base 80 mm wide and 70 mm deep, 6 mm thick. A back rest tilted 70 degrees from the table, 100 mm tall. A front lip 12 mm high with a 12 mm wide cable slot in the base. Round every outside edge with 2 mm.',
   'freecad', 'prompt', '/media/examples/phone-stand.webp',
   true, true, true, true),
  ('00000000-0000-4000-8000-000000000002', null, null,
   'Spur gear',
   'A spur gear with an involute tooth profile, a centre bore and a keyway.',
   'Make a spur gear with module 2, 20 teeth, 20 degree pressure angle and 10 mm face width. Centre bore 8 mm with a 2 mm keyway. Add a 1 mm chamfer on both faces.',
   'openscad', 'prompt', '/media/examples/gear.webp',
   true, true, true, true),
  ('00000000-0000-4000-8000-000000000003', null, null,
   'Print-in-place hinge',
   'A two-leaf hinge that prints assembled, with a clearance gap around the pin.',
   'Make a print-in-place hinge: two leaves 30 mm by 25 mm by 3 mm, three knuckles on each side of a 5 mm pin, and 0.4 mm clearance between the moving parts. Two countersunk screw holes in each leaf.',
   'solidcraft', 'prompt', '/media/examples/hinge.webp',
   true, true, true, true),
  ('00000000-0000-4000-8000-000000000004', null, null,
   'Electronics enclosure',
   'A two-part box with a snap-fit lid, screw posts for a board and a cut-out for a USB connector.',
   'Make an enclosure for a circuit board 60 mm by 40 mm. Inside size 66 mm by 46 mm by 22 mm, walls 2 mm. Four screw posts for M2.5 screws at 3.5 mm from the board corners. A lid that closes with a lip, and a 9 mm by 4 mm opening for USB in one short wall.',
   'freecad', 'prompt', '/media/examples/enclosure.webp',
   true, true, true, true),
  ('00000000-0000-4000-8000-000000000005', null, null,
   'Shelf bracket',
   'An L-shaped wall bracket with a diagonal rib and two screw holes in each arm.',
   'Make an L-shaped shelf bracket: 120 mm tall wall arm and 100 mm deep shelf arm, 25 mm wide, 5 mm thick, with a diagonal rib 5 mm thick joining the arms. Two 5 mm screw holes in each arm, countersunk on the face.',
   'openscad', 'prompt', '/media/examples/bracket.webp',
   true, true, true, true),
  ('00000000-0000-4000-8000-000000000006', null, null,
   'Repaired scan',
   'A scanned part with a hole in its mesh, rebuilt as a clean solid with its main faces and holes recovered.',
   'Reverse-engineer this scanned part. Fit planes to the flat faces and cylinders to the holes, fill the gap in the mesh, and rebuild it as a solid I can edit with the dimensions listed.',
   'solidcraft', 'reverse', '/media/examples/scan-repair.webp',
   true, true, true, true)
on conflict (id) do nothing;

insert into public.design_files
  (id, design_id, owner_id, kind, name, path, size_bytes, shared, content)
values
  -- phone stand
  ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000001', null,
   'skill', 'phone-stand.skill.md', null, null, true,
   $md$# Skill: phone stand

Parameters: base_w 80, base_d 70, base_t 6, tilt 70 deg, back_h 100, lip_h 12, slot_w 12, edge_r 2 (mm).

1. Sketch the base rectangle base_w by base_d on the XY plane and pad it base_t.
2. Sketch the back rest profile on the YZ plane: a line from the rear edge of the base, tilted `tilt` degrees from the table, length back_h. Pad it to base_w, centred.
3. Sketch the front lip on the front edge, lip_h high, and pad it to base_w.
4. Cut the cable slot: a slot_w wide rectangle through the base, centred, behind the lip.
5. Fillet the outside edges with edge_r.

Checks:
- The result is one solid.
- The back rest leans back by `tilt` degrees; measure it.
- The slot goes through the base and does not touch the lip.
$md$),
  ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000001', null,
   'agent', 'phone-stand.agent.md', null, null, true,
   $md$# Agent: phone stand builder

Role: build the phone stand from a written description.

Inputs: the prompt, and the parameters in phone-stand.skill.md. Ask for a value only when the prompt gives none and there is no default.

Tools: FreeCAD, through its Python console (Part Design workbench).

Steps:
1. Read the skill and list each parameter with the value used.
2. Build the sketches and pads in the order the skill gives.
3. Fillet last; if a fillet fails, lower edge_r by 0.5 mm and try again.
4. Run the checks of the skill.

Output: the FreeCAD file, an STL export, and a short list of the parameter values used.
$md$),
  -- spur gear
  ('00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000002', null,
   'skill', 'spur-gear.skill.md', null, null, true,
   $md$# Skill: spur gear

Parameters: module m = 2, teeth z = 20, pressure angle 20 deg, face width 10, bore 8, keyway 2 (mm).

Derived values:
- pitch diameter = m * z = 40
- outside diameter = m * (z + 2) = 44
- root diameter = m * (z - 2.5) = 35
- base diameter = pitch diameter * cos(pressure angle)

Steps:
1. Draw one tooth: the involute curve from the base circle to the outside circle, mirrored about the tooth centre line.
2. Repeat the tooth z times around the Z axis and join with a root circle disc.
3. Extrude to the face width, subtract the bore and the keyway, chamfer both faces by 1.

Checks:
- Tooth count equals z.
- Outside diameter measures 44 within 0.01.
- The bore is concentric with the root circle.
$md$),
  ('00000000-0000-4000-8000-000000000104', '00000000-0000-4000-8000-000000000002', null,
   'agent', 'spur-gear.agent.md', null, null, true,
   $md$# Agent: gear maker

Role: write an OpenSCAD file for a spur gear from module and tooth count.

Inputs: module, teeth, pressure angle, face width, bore, keyway, chamfer.

Tools: OpenSCAD (command line, `openscad -o gear.stl gear.scad`).

Steps:
1. Put every input at the top of the file as a named variable.
2. Compute pitch, outside, root and base diameters as in spur-gear.skill.md.
3. Build the tooth profile as a polygon of involute points and `linear_extrude` it.
4. Subtract the bore and keyway; chamfer with a hull of two scaled slices.
5. Render to STL and report any warning.

Output: gear.scad, gear.stl, and the four computed diameters.
$md$),
  -- hinge
  ('00000000-0000-4000-8000-000000000105', '00000000-0000-4000-8000-000000000003', null,
   'skill', 'print-in-place-hinge.skill.md', null, null, true,
   $md$# Skill: print-in-place hinge

Parameters: leaf 30 x 25 x 3, pin diameter 5, knuckles 3 per side, clearance 0.4, screw hole 3.5 (mm).

Steps:
1. Model leaf A and leaf B as two bodies, each 30 x 25 x 3, with their knuckles along the shared 25 mm edge.
2. Alternate the knuckles: A, B, A, B, A, B along the pin axis. Each knuckle is as long as the edge divided by the knuckle count.
3. Put the pin on leaf A's knuckles. Cut the matching bore in B's knuckles with the pin diameter plus 2 * clearance.
4. Leave a clearance gap between neighbouring knuckles on the axis.
5. Cut two countersunk holes in each leaf, away from the knuckles.

Checks:
- The two leaves do not share any volume.
- The smallest gap between A and B is the clearance value.
- Both bodies print flat with no support under the knuckles.
$md$),
  ('00000000-0000-4000-8000-000000000106', '00000000-0000-4000-8000-000000000003', null,
   'agent', 'print-in-place-hinge.agent.md', null, null, true,
   $md$# Agent: hinge designer

Role: model a hinge that prints assembled.

Inputs: leaf size, pin diameter, knuckle count, clearance, screw hole size.

Tools: SolidCraft (sketch, extrude, cut, boolean, measure).

Steps:
1. Read print-in-place-hinge.skill.md and set each parameter.
2. Build leaf A with the pin, then leaf B with the bore.
3. Measure the gap between the two bodies in three places along the axis.
4. If a gap is below the clearance value, widen it and measure again.
5. Export each leaf as its own body in one file.

Output: the model, an export, and the three measured gaps.
$md$),
  -- enclosure
  ('00000000-0000-4000-8000-000000000107', '00000000-0000-4000-8000-000000000004', null,
   'skill', 'electronics-enclosure.skill.md', null, null, true,
   $md$# Skill: electronics enclosure

Parameters: inside 66 x 46 x 22, wall 2, board 60 x 40, post offset 3.5 from the board corners, screw M2.5, USB opening 9 x 4 (mm).

Steps:
1. Box body: outside size = inside + 2 * wall on each side; pad the floor and the four walls, open at the top.
2. Screw posts: four cylinders at the board corners inset by the post offset, tall enough to lift the board, with a pilot hole for M2.5.
3. USB opening: cut a 9 x 4 rectangle through one short wall, centred on the board's connector height.
4. Lid: a plate the outside size, with a lip that fits inside the walls with a 0.2 clearance.
5. Snap fit: two small bumps on the lip and matching grooves in the walls.

Checks:
- The lid sits flat and does not rock.
- The board fits between the walls and rests on the posts.
- The opening lines up with the connector.
$md$),
  ('00000000-0000-4000-8000-000000000108', '00000000-0000-4000-8000-000000000004', null,
   'agent', 'electronics-enclosure.agent.md', null, null, true,
   $md$# Agent: enclosure builder

Role: build a two-part enclosure around a given circuit board.

Inputs: board size, connector position and size, wall thickness, screw size.

Tools: FreeCAD, through its Python console (Part Design workbench).

Steps:
1. Ask for the connector position if the prompt does not give it.
2. Build the body, posts and opening as in electronics-enclosure.skill.md.
3. Build the lid as a separate body.
4. Place both on the table and check that they do not intersect.
5. Export each part as its own STL.

Output: body.stl, lid.stl, and the inside dimensions used.
$md$),
  -- bracket
  ('00000000-0000-4000-8000-000000000109', '00000000-0000-4000-8000-000000000005', null,
   'skill', 'shelf-bracket.skill.md', null, null, true,
   $md$# Skill: shelf bracket

Parameters: wall arm 120, shelf arm 100, width 25, thickness 5, rib thickness 5, screw hole 5 (mm).

Steps:
1. Draw the L profile: two rectangles sharing the inside corner, thickness 5, and extrude by the width.
2. Add the rib: a right triangle from the inside corner out to the ends of both arms, extruded to the rib thickness and centred on the width.
3. Drill two holes in each arm along the centre line, spaced evenly.
4. Countersink the holes on the face that meets the wall (wall arm) and on the face away from the shelf (shelf arm).

Checks:
- The angle between the arms is 90 degrees.
- The holes clear the rib by at least one hole diameter.
- The part is one solid.
$md$),
  ('00000000-0000-4000-8000-00000000010a', '00000000-0000-4000-8000-000000000005', null,
   'agent', 'shelf-bracket.agent.md', null, null, true,
   $md$# Agent: bracket designer

Role: write an OpenSCAD file for a wall bracket from its arm lengths.

Inputs: arm lengths, width, thickness, rib thickness, hole size.

Tools: OpenSCAD (command line, `openscad -o bracket.stl bracket.scad`).

Steps:
1. Declare every input as a variable at the top.
2. Build the arms with `cube`, the rib with a `linear_extrude` of a triangle polygon.
3. Subtract the holes with `cylinder` and a cone for the countersink.
4. Render, and read the warnings.

Output: bracket.scad, bracket.stl, and the list of values used.
$md$),
  -- repaired scan
  ('00000000-0000-4000-8000-00000000010b', '00000000-0000-4000-8000-000000000006', null,
   'skill', 'repaired-scan.skill.md', null, null, true,
   $md$# Skill: repair a scan and rebuild it as a solid

Input: a mesh from a scanner (STL or OBJ) that has holes in its surface.

Steps:
1. Check the mesh: list open edges, flipped faces and loose pieces. Remove loose pieces.
2. Fill small gaps by closing the open edge loops; leave large gaps for step 4.
3. Detect planes and cylinders on the mesh and fit them. Record each fit with its error.
4. For a large gap, extend the neighbouring fitted surfaces until they meet, and trim.
5. Build the solid from the fitted surfaces, then sketch and recreate the holes as cylinders.
6. Compare the solid to the scan.

Checks:
- The solid is closed.
- The largest distance between solid and scan is reported, in mm.
- Every hole has a diameter and a position in the list.
$md$),
  ('00000000-0000-4000-8000-00000000010c', '00000000-0000-4000-8000-000000000006', null,
   'agent', 'repaired-scan.agent.md', null, null, true,
   $md$# Agent: scan to solid

Role: turn a repaired scan into an editable solid model.

Inputs: the mesh file and the units it is in.

Tools: SolidCraft (mesh import, surface fitting, sketch, extrude, boolean, measure).

Steps:
1. Import the mesh and confirm the units with the user if the size looks wrong.
2. Follow repaired-scan.skill.md, in order.
3. After each step, say what was changed and how many faces or edges it touched.
4. Stop and report if a fit error is larger than the scanner's stated accuracy.

Output: the solid, a list of fitted planes and holes with their measured values, and the largest deviation from the scan.
$md$)
on conflict (id) do nothing;

-- Image paths, also for a database where the rows above already existed.
update public.designs d set image_path = v.path
from (values
  ('00000000-0000-4000-8000-000000000001'::uuid, '/media/examples/phone-stand.webp'),
  ('00000000-0000-4000-8000-000000000002'::uuid, '/media/examples/gear.webp'),
  ('00000000-0000-4000-8000-000000000003'::uuid, '/media/examples/hinge.webp'),
  ('00000000-0000-4000-8000-000000000004'::uuid, '/media/examples/enclosure.webp'),
  ('00000000-0000-4000-8000-000000000005'::uuid, '/media/examples/bracket.webp'),
  ('00000000-0000-4000-8000-000000000006'::uuid, '/media/examples/scan-repair.webp')
) as v(id, path)
where d.id = v.id;
