"""Per-project startup. JSON jobs only, explicitly enabled by the local launcher."""
import unreal as ue
from pathlib import Path
import os, time, json, re, traceback

class FluxWorkspace:
    def __init__(self):
        self.saved = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_saved_dir()))
        self.inbox = self.saved / 'FluxInbox'
        self.last = self.saved / 'FluxLast.json'
        self.enabled = '-FluxBridge' in ue.SystemLibrary.get_command_line().split()
        self.ready = False
        self.next = time.monotonic() + 2
        self.hook = ue.register_slate_post_tick_callback(self.tick)
        self.busy = False

    def write(self, file, data):
        tmp = file.with_suffix('.tmp')
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
        tmp.replace(file)

    def open(self, kind='asset'):
        if not self.last.is_file():
            return False
        name=json.loads(self.last.read_text(encoding='utf-8'))[kind]
        if not re.fullmatch(r'/Game/Flux/(?:LS|NS)_[\w]+\.[\w]+',name):
            raise ValueError('Invalid asset path')
        obj = ue.load_asset(name)
        if not obj:
            return False
        if kind=='asset':
            current=ue.LevelSequenceEditorBlueprintLibrary.get_current_level_sequence()
            if current and current.get_path_name().startswith('/Game/Flux/LS_'):
                ue.LevelSequenceEditorBlueprintLibrary.close_level_sequence()
        return ue.get_editor_subsystem(ue.AssetEditorSubsystem).open_editor_for_assets([obj])

    def tick(self, dt):
        if self.busy or time.monotonic()<self.next:
            return
        self.next = time.monotonic()+.5
        self.busy = True
        try:
            if not self.ready:
                if ue.AssetRegistryHelpers.get_asset_registry().is_loading_assets():
                    return
                self.ready=True
                if not self.enabled:
                    ue.unregister_slate_post_tick_callback(self.hook)
                opened = self.open()
                ue.log('FLUX_READY '+str(opened))
            if not self.enabled:
                return
            if time.monotonic()>=getattr(self,'next_health',0):
                self.write(self.saved/'FluxStatus.json', {'pid':os.getpid(),'updated':time.time()})
                self.next_health=time.monotonic()+3
            for file in self.inbox.glob('*.job'):
                if not re.fullmatch('[a-f0-9-]{36}',file.stem):
                    continue
                working = file.with_suffix('.working')
                file.replace(working)
                try:
                    data=json.loads(working.read_text(encoding='utf-8'))
                    if data.get('open') in ['asset','sequence']:
                        result={'ok':bool(self.open(data['open']))}
                    else:
                        from flux_ue import convert
                        result=convert(working, True)
                        result['ok']=True
                        self.write(self.last,result)
                except Exception:
                    result={'ok':False,'error':traceback.format_exc()}
                    ue.log_warning(result['error'])
                self.write(working.with_suffix('.result.json'),result)
                working.replace(working.with_suffix('.json'))
                break
        except Exception:
            ue.log_warning(traceback.format_exc())
            self.next = time.monotonic()+3
        finally:
            self.busy=False

if '-executepythonscript=' not in ue.SystemLibrary.get_command_line().lower():
    flux_workspace = FluxWorkspace()

