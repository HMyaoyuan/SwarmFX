"""Read-back assertions for the generated system, run with -ExecutePythonScript in a fresh UE process."""
import unreal as ue
from pathlib import Path
import json

def verify(report):
    asset=ue.load_asset(report['asset'])
    seq=ue.load_asset(report['sequence'])
    assert asset and seq
    assert len(seq.get_bindings())==2
    actors=seq.get_spawnables()
    assert len(actors)==1
    actor=actors[0]
    children=[b for b in seq.get_bindings() if b.get_parent().is_valid()]
    assert len(children)==1 and children[0].get_parent().get_name()==actor.get_name()
    component=actor.get_object_template().get_editor_property('niagara_component')
    assert component.get_asset().get_path_name()==report['asset']
    assert children[0].get_name()==component.get_name()
    tracks=[track for track in children[0].get_tracks() if track.get_class().get_name()=='MovieSceneNiagaraSystemTrack']
    assert len(tracks)==1 and len(tracks[0].get_sections())==1
    section=tracks[0].get_sections()[0]
    fps=seq.get_display_rate()
    assert [section.get_start_frame(),section.get_end_frame(),fps.numerator//fps.denominator]==report['section']
    assert not any(n.startswith('Input not available') for n in report['notes'])
    ue.log('FLUX_VERIFIED '+report['asset']+' '+str(report['section'])+' '+str(section.get_editor_property('age_update_mode')))

if __name__=='__main__':
    saved=Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_saved_dir()))
    verify(json.loads((saved/'FluxLast.json').read_text(encoding='utf-8')))
    if (saved/'PulseReport.json').exists():
        verify(json.loads((saved/'PulseReport.json').read_text(encoding='utf-8')))

