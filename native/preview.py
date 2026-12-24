"""Create a local preview level once, then evaluate the latest sequence inside Sequencer."""
import unreal as ue
from pathlib import Path
import json

def setup():
    saved=Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_saved_dir()))
    report=json.loads((saved/'FluxLast.json').read_text(encoding='utf-8'))
    level=ue.get_editor_subsystem(ue.LevelEditorSubsystem)
    path='/Game/Flux/Preview'
    if not ue.EditorAssetLibrary.does_asset_exist(path):
        if not level.new_level_from_template(path,'/Engine/Maps/Templates/Template_Default'):
            raise RuntimeError('Could not create a copy of the default map')
        editor=ue.get_editor_subsystem(ue.UnrealEditorSubsystem)
        editor.set_level_viewport_camera_info(ue.Vector(-630,-475,260),ue.Rotator(-15,0,37))
        assert level.save_current_level()
    else:
        assert level.load_level(path)
    screen=ue.LevelSequenceEditorBlueprintLibrary
    seq=ue.load_asset(report['sequence'])
    assert screen.open_level_sequence(seq)
    try:
        screen.refresh_current_level_sequence()
        screen.set_current_time(min(report['section'][0]+45,report['section'][1]-1))
        for b in seq.get_bindings():
            objects=screen.get_bound_objects(seq.get_binding_id(b))
            ue.log('FLUX_BINDING '+b.get_name()+' = '+str([o.get_name() for o in objects]))
            if b.get_parent().is_valid():
                assert len(objects)==1 and objects[0].get_asset().get_path_name()==report['asset']
                ue.log('FLUX_PLAYBACK '+str(objects[0].get_desired_age()))
    finally:
        screen.close_level_sequence()

if __name__=='__main__':setup()

