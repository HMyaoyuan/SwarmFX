# SwarmFX VFX resource library

* Kenney Vleugels, Particle Pack 1.1. 80 original PNGs, 512 × 512, CC0 1.0. The original filenames and PNG contents are preserved. See Kenney.txt, https://kenney.nl/assets/particle-pack and https://github.com/Calinou/kenney-particle-pack/tree/ab7086639ee73be31abd87feb21bf1402d4e8144/addons/kenney_particle_pack
* RPicster, Godot particle and VFX textures. 12 original transparent PNGs, 1024 × 1024, CC0 1.0. See RPicster.txt and https://github.com/RPicster/Godot-particle-and-vfx-textures/tree/9bb6fe7cc50534e171d2093630f3288773c8c865/textures/1024/alpha
* SwarmFX generates the six seamless noise/flow maps, six mask/gradient maps and one 16-frame shockwave atlas with build-vfx.mjs. The material graphs and instances are authored for this editor. No Unreal Engine content or executable shaders from external material packs are included.

The eight archives contain the PNGs and separate 96 × 96 RGBA masks for the sprite renderer. These masks use the original alpha channel or, for data maps, the red channel. WebGPU samples full-resolution PNGs. The compatibility masks support CPU fallback and old project readers. hashes.json records SHA-256 of each PNG. Run node build-vfx.mjs to regenerate the fields and rebuild from the archived originals offline. Optionally pass the two upstream PNG directories in the order listed above.
