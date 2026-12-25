"""Convert KiCad STEP packages to a small reusable GLB. Run from the repo root."""
import sys
from pathlib import Path
import bpy
from OCP.STEPControl import STEPControl_Reader
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED
from OCP.TopoDS import TopoDS
from OCP.BRep import BRep_Tool
from OCP.TopLoc import TopLoc_Location
from OCP.BRepMesh import BRepMesh_IncrementalMesh

bpy.ops.wm.read_factory_settings(use_empty=True)
def material(name, color, metal, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    inputs = m.node_tree.nodes.get('Principled BSDF').inputs
    inputs['Base Color'].default_value = (*color, 1)
    inputs['Metallic'].default_value = metal
    inputs['Roughness'].default_value = rough
    return m
case = material('Molded resin', (.009,.012,.017), 0, .56)
lead = material('Tinned leads', (.65,.7,.73), .85, .28)

def package(name, path, half_width):
    reader = STEPControl_Reader()
    reader.ReadFile(str(path))
    reader.TransferRoots()
    solid = reader.OneShape()
    BRepMesh_IncrementalMesh(solid,.035,False,.55,True).Perform()
    exp = TopExp_Explorer(solid, TopAbs_FACE)
    verts, faces, indices = [], [], []
    while exp.More():
        face = TopoDS.Face(exp.Current())
        loc = TopLoc_Location()
        tri = BRep_Tool.Triangulation_s(face, loc)
        offset = len(verts)-1
        for i in range(1,tri.NbNodes()+1):
            verts.append(tri.Node(i).Transformed(loc.Transformation()).Coord())
        for i in range(1,tri.NbTriangles()+1):
            f = [offset+n for n in tri.Triangle(i).Get()]
            if face.Orientation()==TopAbs_REVERSED:
                f.reverse()
            faces.append(f)
            indices.append(int(any(max(abs(verts[j][k]) for k in range(1 if name=="SOIC8" else 2))>half_width+.02 for j in f)))
        exp.Next()
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(case)
    mesh.materials.append(lead)
    for poly, idx in zip(mesh.polygons,indices):
        poly.material_index=idx
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=.00001)
    bpy.ops.uv.smart_project(island_margin=.004)
    bpy.ops.object.mode_set(mode='OBJECT')
    obj.select_set(False)
    print(name, list(obj.dimensions),len(mesh.polygons),sum(indices),len(mesh.uv_layers))
    assert len(mesh.uv_layers) and 0 < sum(indices) < len(faces)
lib=Path(sys.argv[1])
package('SOIC8',lib/'Package_SO.3dshapes/SOIC-8_3.9x4.9mm_P1.27mm.step',1.95)
package('LQFP48',lib/'Package_QFP.3dshapes/LQFP-48_7x7mm_P0.5mm.step',3.5)
bpy.ops.export_scene.gltf(filepath=str(Path('assets/packages.glb').resolve()),export_format='GLB', export_yup=True)
