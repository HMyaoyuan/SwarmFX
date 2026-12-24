"""Run inside Unreal Editor. Only converts data into new /Game/Flux packages."""
import json
import math
import re
import traceback
from pathlib import Path
import unreal as ue

root = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_dir()))
saved = root / 'Saved'

def safe_name(value):
    return re.sub(r'[^A-Za-z0-9_\u4e00-\u9fff]', '_', str(value))[:44] or 'Effect'

def fresh(label):
    name, short = ue.AssetToolsHelpers.get_asset_tools().create_unique_asset_name('/Game/Flux/'+safe_name(label), '')
    return str(short)

def pack(name, cls, factory):
    asset = ue.AssetToolsHelpers.get_asset_tools().create_asset(fresh(name), '/Game/Flux', cls, factory)
    if not asset:
        raise RuntimeError('Cannot create '+name)
    return asset

def build_system(project):
    fx = ue.FXConverterUtilitiesLibrary
    stage = ue.ScriptExecutionCategory
    def F(n):return fx.create_script_input_float(n)
    def I(n):return fx.create_script_input_int(n)
    def V(x,y,z):return fx.create_script_input_vector(ue.Vector(x,y,z))
    def enum(path,name):return fx.create_script_input_enum('/Niagara/Enums/'+path+'.'+path.split('/')[-1], name)
    if project.get('version') != 1 or not 1 <= len(project['emitters']) <= 24:
        raise ValueError('Expected a Flux project with 1–24 emitters')
    name = safe_name(project['name'])
    system = pack('NS_'+name, ue.NiagaraSystem, ue.NiagaraSystemFactoryNew())
    report = {'asset':system.get_path_name(),'mapped':[], 'notes':[], 'emitters':[]}
    ctx = fx.create_system_conversion_context(system)
    notes = report['notes']
    def param(mod, key, value, toggle=False):
        if not mod.set_parameter(key, value, toggle, toggle):
            notes.append('Input not available: '+key)
    def module(em, phase, path, version=(1,0)):
        key = path.split('/')[-1]
        asset = fx.create_asset_data('/Niagara/Modules/'+path+'.'+key)
        item = em.find_or_add_module_script(key, ue.CreateScriptContextArgs(asset, list(version)), phase)
        if not item:
            raise RuntimeError('Module not available: '+path)
        report['mapped'].append(key)
        return item
    def typed(spec):
        k,v=spec['type'],spec['value']
        if k=='NiagaraFloat':return F(v)
        if k=='NiagaraBool':return fx.create_script_input_bool(v)
        if k in ['NiagaraInt32','NiagaraInt']:return I(v)
        if k=='Vector2f':return fx.create_script_input_vec2(ue.Vector2D(*v))
        if k=='Vector3f':return V(*v)
        if k=='Vector4f':return fx.create_script_input_vec4(ue.Vector4(*v))
        if k=='LinearColor':return fx.create_script_input_linear_color(ue.LinearColor(*v))
        raise ValueError('Unsupported type '+k)
    def extra(em,ident,phase,category):
        for spec in project.get('nativeModules',[]):
            if spec['id']!=ident or spec['stage']!=phase:continue
            item=module(em,category,spec['path'],spec['version'])
            for arg in spec['inputs']:
                param(item,arg['name'],typed(arg))
            report.setdefault('nativeModules',[]).append(spec)
    try:
        for n,e in enumerate(project['emitters']):
            enabled = set(e['modules']) - set(e.get('muted',[]))
            tm = e.get('timing',{})
            if tm.get('mode') == 'system':
                tm = dict(tm, **project.get('state',{}))
            ident = 'FX_'+str(n+1)+'_'+safe_name(e['name'])
            em = ctx.add_empty_emitter(ident)
            em.set_enabled(bool(e.get('enabled',True) and 'spawn' in enabled and 'render' in enabled))
            report['emitters'].append(ident)
            m = module(em,stage.EMITTER_UPDATE,'Emitter/EmitterState')
            param(m,'Life Cycle Mode',enum('ENiagaraEmitterLifeCycleMode','Self'))
            param(m,'Loop Behavior',enum('ENiagara_EmitterStateOptions',{'infinite':'Infinite','once':'Once','multiple':'Multiple'}[tm.get('loop','infinite')]))
            param(m,'Loop Duration',F(tm.get('duration',project['duration'])))
            if tm.get('loop')=='multiple':
                param(m,'Loop Count',I(tm.get('loops',1)))
            if tm.get('delay',0) or tm.get('interval',0):
                param(m,'Loop Delay',F(tm.get('delay') or tm['interval']),True)
                param(m,'Delay First Loop Only',fx.create_script_input_bool(bool(tm.get('firstOnly',True) and not tm.get('interval'))),True)
            if tm.get('response')=='kill':
                param(m,'Inactive Response',enum('ENiagaraInactiveMode','Kill (Emitter and Particles Die Immediately)'))
            if e['rate']:
                m=module(em,stage.EMITTER_UPDATE,'Emitter/SpawnRate')
                param(m,'SpawnRate',F(e['rate']*tm.get('rateScale',1)))
                if tm.get('probability',1)!=1: param(m,'Spawn Probability',F(tm['probability']),True)
            if e['burst']:
                m=module(em,stage.EMITTER_UPDATE,'Emitter/SpawnBurst_Instantaneous')
                param(m,'Spawn Count',I(int(e['burst'])))
                param(m,'Spawn Time',F(tm.get('burstTime',0)))
            extra(em,e['id'],'emitterUpdate',stage.EMITTER_UPDATE)
            init=module(em,stage.PARTICLE_SPAWN,'Spawn/Initialization/V2/InitializeParticle')
            param(init,'Lifetime',F(e['life']))
            if 'shape' in enabled and e['shape']!='point':
                m=module(em,stage.PARTICLE_SPAWN,'Spawn/Location/V2/ShapeLocation')
                shape=e['shape']
                if shape=='box':
                    param(m,'Shape Primitive',enum('Location/ENiagara_LocationShapes','Box / Plane'))
                    param(m,'Box Size',V(200*e['radius'],200*e['radius'],400*e['width']))
                elif shape in ['ring','galaxy']:
                    param(m,'Shape Primitive',enum('Location/ENiagara_LocationShapes','Ring / Disc'))
                    param(m,'Ring Radius',F(100*e['radius']))
                    if shape=='galaxy':notes.append(ident+': spiral approximated by disc')
                else:
                    param(m,'Shape Primitive',enum('Location/ENiagara_LocationShapes','Sphere'))
                    param(m,'Sphere Radius',F(100*e['radius']))
                    if shape!='sphere':notes.append(ident+': '+shape+' approximated by sphere')
                if any(e[k] for k in ('x','y','z')):param(m,'Offset',V(e['x']*100,e['z']*100,e['y']*100),True)
            if 'motion' in enabled:
                m=module(em,stage.PARTICLE_SPAWN,'Spawn/Velocity/AddVelocity')
                param(m,'Velocity',V(e['speed']*100,0,e['rise']*100))
            sx=max(.2,float(e['size'])*1.4)
            extra(em,e['id'],'particleSpawn',stage.PARTICLE_SPAWN)
            em.set_parameter_directly('Particles.SpriteSize',fx.create_script_input_vec2(ue.Vector2D(sx*e['stretch'],sx)),stage.PARTICLE_UPDATE)
            if e['kind']=='ribbon':em.set_parameter_directly('Particles.RibbonWidth',F(sx*.42),stage.PARTICLE_UPDATE)
            color=e['palette'][len(e['palette'])//2][1]
            rgb=[(int(color[i:i+2],16)/255)**2.2*(1+2*e['glow']) for i in (1,3,5)]
            em.set_parameter_directly('Particles.Color',fx.create_script_input_linear_color(ue.LinearColor(*rgb,e['alpha'])),stage.PARTICLE_UPDATE)
            module(em,stage.PARTICLE_UPDATE,'Update/Lifetime/ParticleState',(1,1))
            for k in e['modules']:
                if k not in enabled: continue
                if k=='gravity':
                    param(module(em,stage.PARTICLE_UPDATE,'Update/Forces/GravityForce'),'Gravity',V(0,0,e['gravity']*100))
                if k=='drag':
                    param(module(em,stage.PARTICLE_UPDATE,'Update/Forces/Drag',(1,1)),'Drag',F(e['drag']))
                if k=='noise':
                    m=module(em,stage.PARTICLE_UPDATE,'Update/Forces/V2/CurlNoiseForce',(1,3))
                    param(m,'Noise Strength',F(e['noise']*250))
                    param(m,'Noise Frequency',F(e['frequency']*.01))
                if k=='vortex':
                    m=module(em,stage.PARTICLE_UPDATE,'Update/Forces/VortexForce')
                    param(m,'Vortex Force Amount',F(e['spin']*180))
            extra(em,e['id'],'particleUpdate',stage.PARTICLE_UPDATE)
            module(em,stage.PARTICLE_UPDATE,'Solvers/SolveForcesAndVelocity',(1,1))
            if e['kind']=='ribbon':
                renderer=ue.NiagaraRibbonRendererProperties()
                renderer.set_editor_property('material',ue.load_asset('/Niagara/DefaultAssets/DefaultRIbbonMaterial'))
                em.add_renderer('RibbonRenderer',renderer)
            else:
                renderer=ue.NiagaraSpriteRendererProperties()
                renderer.set_editor_property('material',ue.load_asset('/Niagara/DefaultAssets/DefaultSpriteMaterial'))
                em.add_renderer('SpriteRenderer',renderer)
                if e['kind']!='sprite':notes.append(ident+': '+e['kind']+' approximated by sprite')
            if e.get('scripts') or e.get('bindings') or enabled & {'fluid','collision'}:
                notes.append(ident+': custom code, dynamic inputs, fluid and collision require manual adaptation')
        ctx.finalize()
    finally:
        ctx.cleanup()
    if not ue.EditorAssetLibrary.save_loaded_asset(system,False):raise RuntimeError('Save failed')
    notes.append('Native approximation: static colors and size, approximate motion, timing and shapes. WebGPU curves, scripts, renderer materials and keyed tracks remain in the source JSON.')
    return system, report

def build_sequence(project,system,report):
    sequence=pack('LS_'+safe_name(project['name']),ue.LevelSequence,ue.LevelSequenceFactoryNew())
    q=project.get('sequence',{})
    fps=int(q.get('fps',60))
    sequence.set_display_rate(ue.FrameRate(fps,1))
    sequence.set_playback_start(0)
    sequence.set_playback_end(round(project['duration']*fps))
    actors=ue.get_editor_subsystem(ue.EditorActorSubsystem)
    temp=actors.spawn_actor_from_class(ue.NiagaraActor,ue.Vector(0,0,0),ue.Rotator(0,0,0),transient=True)
    try:
        comp=temp.get_editor_property('niagara_component')
        comp.set_editor_property('auto_activate',False)
        comp.set_asset(system)
        # The editor subsystem API needs an active Sequencer. This works on a new, unopened sequence.
        actor=sequence.add_spawnable_from_instance(temp)
        if not actor.is_valid() or not actor.get_object_template():
            raise RuntimeError('Sequencer did not create a NiagaraActor template')
        binding=sequence.add_possessable(comp)
        previous=binding.get_parent()
        binding.set_parent(actor)
        if previous.is_valid() and str(previous.get_id())!=str(actor.get_id()) and not previous.get_object_template():
            previous.remove()
            binding.set_parent(actor)
        if not binding.get_parent().is_valid() or binding.get_parent().get_name()!=actor.get_name():
            raise RuntimeError('Niagara component did not bind to the spawnable')
        track=binding.add_track(ue.MovieSceneNiagaraSystemTrack)
    finally:
        actors.destroy_actor(temp)
    section=track.add_section()
    section.set_range(round(q.get('start',0)*fps),round(q.get('end',project['duration'])*fps))
    mode={'desired':'DESIRED_AGE','tick':'TICK_DELTA_TIME','noSeek':'DESIRED_AGE_NO_SEEK'}.get(q.get('mode'),'DESIRED_AGE')
    section.set_editor_property('age_update_mode',getattr(ue.NiagaraAgeUpdateMode,mode))
    if len(sequence.get_bindings())!=2 or not actor.get_object_template().get_editor_property('niagara_component').get_asset():
        raise RuntimeError('Cannot validate system binding')
    if not ue.EditorAssetLibrary.save_loaded_asset(sequence,False): raise RuntimeError('Could not save sequence')
    report['sequence']=sequence.get_path_name()
    report['section']=[section.get_start_frame(),section.get_end_frame(),fps]
    return sequence

def convert(file, show=False):
    p=json.loads(Path(file).read_text(encoding='utf-8-sig'))
    system,report=build_system(p)
    try: build_sequence(p,system,report)
    except Exception as e:
        report['notes'].append('Sequence error: '+str(e))
        ue.log_warning('FLUX_SEQUENCE '+traceback.format_exc())
    if show:
        ue.get_editor_subsystem(ue.AssetEditorSubsystem).open_editor_for_assets([system])
    report['complete']=bool(report.get('sequence')) and not any(n.startswith('Input not available:') for n in report['notes'])
    return report

def run_file(file,show=False):
    file=Path(file)
    try:
        result=convert(file,show)
        result['ok']=True
    except Exception:
        result={'ok':False,'error':traceback.format_exc()}
    ue.log('FLUX_RESULT '+json.dumps(result,ensure_ascii=False))
    file.with_suffix('.result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    return result

if __name__=='__main__':
    run_file(saved/'Input.json')
