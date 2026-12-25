"""Build an editable, packed Blender project and render CPU Cycles views."""
from pathlib import Path
import math
import bpy
import numpy as np
from mathutils import Vector
import sys

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(Path('assets/DAB.glb').resolve()), merge_vertices=False)
scene = bpy.context.scene
parts = {o.get("componentId"): o for o in scene.objects if o.get("componentId")}
assert len(parts) == 31, list(parts)
for name, obj in parts.items():
    obj.name = name + "  " + obj.name.split(" — ")[-1]
    obj["home"] = list(obj.location)
# The runtime mesh optimizer strips unused UVs from solid-color ICs.
# Restore editable UV islands once per shared mesh for offline authoring.
for obj in list(scene.objects):
    if obj.type != 'MESH' or obj.data.uv_layers:
        continue
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(island_margin=.004)
    bpy.ops.object.mode_set(mode='OBJECT')
for obj in scene.objects:
    if obj.type != 'MESH':
        continue
    if 'winding' in obj.name.lower() or 'sleeve' in obj.name.lower():
        for f in obj.data.polygons:
            f.use_smooth = True
    for mat in obj.data.materials:
        if not mat or not mat.use_nodes: continue
        tree = mat.node_tree
        shader = next((n for n in tree.nodes if n.type=='BSDF_PRINCIPLED'), None)
        if not shader or shader.inputs['Normal'].is_linked: continue
        if any(t in obj.name for t in ['ferrite','Semiconductor package','aluminum','thermal shelf','mounting rail','solder mask']):
            noise=tree.nodes.new('ShaderNodeTexNoise')
            noise.inputs['Scale'].default_value=230
            noise.location=(-600,-510)
            bump=tree.nodes.new('ShaderNodeBump')
            bump.location=(-280,-510)
            bump.inputs['Strength'].default_value=.16
            bump.inputs['Distance'].default_value=.001
            tree.links.new(noise.outputs['Fac'],bump.inputs['Height'])
            tree.links.new(bump.outputs[0],shader.inputs['Normal'])
        if 'winding' in obj.name.lower():
            shader.inputs['Coat Weight'].default_value=.28
            shader.inputs['Coat Roughness'].default_value=.19

# A packed float environment closely matching the browser softboxes.
h,w=256,512
e,a=np.mgrid[:h,:w]
e=(e/h-.5)*math.pi
a=(a/w-.5)*math.pi*2
x=np.cos(a)*np.cos(e)
def soft(u,v,p,q):
    return np.exp(-((a-u)/p)**8-((e-v)/q)**8)
energy=(.08+.18*(np.sin(e)+1)+.28*np.maximum(0,x)+.5*np.maximum(0,np.sin(e))
    +4.9*soft(2.38,.65,.61,.37)+2.9*soft(-.45,.46,.27,.62)+2.7*soft(.47,.38,.12,.66)
    +2.6*soft(1.86,-.22,.27,.48)+1.6*soft(-1.7,-.14,.41,.25)+1.6*soft(1.25,1.14,1.9,.16))
image=bpy.data.images.new('Studio HDR',width=w,height=h,float_buffer=True)
image.pixels.foreach_set(np.stack((energy*.96,energy,energy*1.06,np.ones_like(energy)),axis=2).astype('f').ravel())
image.pack()
scene.world=bpy.data.worlds.new('Studio')
scene.world.use_nodes=True
nt=scene.world.node_tree
env=nt.nodes.new('ShaderNodeTexEnvironment')
env.location=(-580,0)
env.image=image
nt.links.new(env.outputs[0],nt.nodes['Background'].inputs[0])
nt.nodes['Background'].inputs[1].default_value=.48

def aim(obj, target):
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
def light(name,pos,power,size):
    bpy.ops.object.light_add(type='AREA',location=pos)
    obj=bpy.context.object
    obj.name=name
    obj.data.energy=power
    obj.data.shape='DISK'
    obj.data.size=size
    aim(obj,(0,0,0))
light('Large softbox',(-6,-6,11),1350,7)
light('Rim',(4,6,7),850,5)
light('Fill',(8,-7,4),420,5)
bpy.ops.mesh.primitive_plane_add(size=300,location=(0,0,-1.385))
floor=bpy.context.object
floor.name='Studio sweep'
mat=bpy.data.materials.new('Porcelain background')
mat.diffuse_color=(.78,.79,.8,1)
floor.data.materials.append(mat)
scene.render.engine='CYCLES'
scene.cycles.device='CPU'
scene.cycles.samples=12
scene.cycles.seed=315
scene.cycles.use_denoising=True
scene.cycles.max_bounces=5
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.render.threads_mode='FIXED'
scene.render.threads=8
scene.render.resolution_x,scene.render.resolution_y=1500,980
cameras={}
for name,pos,target,lens in [
    ('assembly',(10,-16,10),(0,0,.25),46),
    ('magnetics',(1.6,-7,4.5),(-.93,0,1.34),62),
    ('driver',(4.3,-6.8,6.3),(2,-2.55,1.02),57),
    ('reverse',(-10,16,10),(0,0,.25),46)]:
    bpy.ops.object.camera_add(location=pos)
    cam=bpy.context.object
    cam.data.lens=lens
    cam.name=name
    aim(cam,target)
    cameras[name]=cam
scene.camera=cameras['assembly']
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(Path('assets/DAB.blend').resolve()),compress=True)
if '--save-only' in sys.argv:
    sys.exit(0)
for name in sys.argv[1:] or ['assembly','magnetics','driver','reverse']:
    scene.camera=cameras[name]
    scene.render.filepath=str(Path('docs/rendering/cycles-'+name+'.png').resolve())
    bpy.ops.render.render(write_still=True)
