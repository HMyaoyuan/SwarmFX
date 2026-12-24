"""Export the editor's installed Asset Viewer environment for the local viewport."""
import os
import unreal

destination = os.path.join(unreal.Paths.project_saved_dir(), 'FluxPreview.hdr')
tex = unreal.load_asset('/Engine/EditorMaterials/AssetViewer/EpicQuadPanorama_CC+EV1')
if not tex:
    raise RuntimeError('Missing Asset Viewer environment')
job = unreal.AssetExportTask()
job.object = tex
job.filename = unreal.Paths.convert_relative_path_to_full(destination)
job.exporter = unreal.TextureCubeExporterHDR()
job.automated = True
job.prompt = False
job.replace_identical = True
if not unreal.Exporter.run_asset_export_task(job):
    raise RuntimeError(str(job.errors))
unreal.log('Local environment exported to ' + job.filename)
