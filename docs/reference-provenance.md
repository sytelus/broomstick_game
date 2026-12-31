# Reference provenance and character tooling

Research checked on **31 December 2026**. This document distinguishes statements by a poster, independently retrieved metadata, and capabilities documented by tool vendors. It is a best-effort search, not a certification of how the reference was made.

## What the reference actually establishes

The requested reference is [Klaus's X post](https://x.com/askklaus/status/2138261673022804210). [FxTwitter's metadata response](https://api.fxtwitter.com/askklaus/status/2138261673022804210) identifies a 185.4-second, 1280×720 video posted on 30 December 2026. The caption claims a combination of “opus 5.6 and Astra 6.3,” “no blender or game engine,” an environment made with WebGL, and five days of work. These are the poster's claims; the metadata does not establish the rendering implementation.

Crucially, Klaus replies **“not mine someone did in reddit”** in the [mirrored exact thread](https://xitter.cf/askklaus/status/2138261673022804210). We should not credit Klaus as the developer or infer the engine from unrelated projects on his profile.

Two secondary accounts lead to this apparent original Reddit post:

- [Last year we could only ghibify images now we can make full blown 3D animations and games!](https://www.reddit.com/r/ChatGPT/comments/1ywxrs1/last_year_we_could_only_ghibify_images_now_we_can/)
- The linking accounts are [Vibefriends](https://vibefriends.com/news/cmyahzunu02ri01mcsfckp9t0) and [Wink](https://wink.run/pings/content/253317). The former links a Reddit short URL; the latter exposes the full permalink above.
- [Redlisten's public index](https://redlisten.com/r/chatgpt) reproduces the beginning of that post: the author says they spent five days using Astra and Opus, starting with a 15-second reference video generated in Seedance, then having Astra build the environment.

Direct retrieval of the Reddit post was unavailable during this research. The author's identity, full workflow, and any source links in that thread therefore remain unverified. The exact X post's retrieved text contains no repository or playable URL. **No source project or original asset bundle for this exact clip was located.** That does not establish that none exists.

The X replies disagree about whether the result is code-rendered or generative video. Those comments are opinions, not technical evidence. A recording alone does not establish playable controls, collision, or an available game. Equally, we have insufficient evidence to declare that the 185-second clip is entirely generated video. The project's documentation should describe our implementation as a playable reconstruction, not an exact port of a verified original game.

### A related concept is a different video

A reply mentions Lex's earlier concept. [Lex's own post](https://x.com/lexx_aura/status/2053209004294168913), corroborated by its [metadata](https://api.fxtwitter.com/lexx_aura/status/2053209004294168913), is dated 9 May 2026, has a **38.433-second** video, and explicitly says “Seedance 2.0.” Its caption describes Kiki taking the scenic route through the anime multiverse. It is not the same upload or duration as the requested December video. Its stated production method must not be silently applied to the later clip.

Only public page text and metadata were retrieved for this investigation. No remote video or soundtrack was downloaded. Local silent reference material is a visual comparison aid and is not required by the application or its asset build.

## Current image-to-3D and rigging options

“Image-to-3D” generates a plausible asset conditioned on an image. It does not recover an exact original model, and hidden surfaces are underdetermined. Animation-ready topology, weights, clothing, props, and material response require a separate review even when a service produces a polished preview.

| Tool and primary documentation | Verified capability | Practical constraint here |
| --- | --- | --- |
| [Microsoft TRELLIS.2](https://github.com/microsoft/TRELLIS.2), [model card](https://huggingface.co/microsoft/TRELLIS.2-4B) | 4B-parameter image-to-3D model; O-Voxel representation handles open surfaces and complex topology; PBR attributes and GLB export. The repository states that model and code use MIT terms, with separately licensed dependencies. | Documented inference requires Linux, an NVIDIA GPU with at least 24 GB VRAM, and CUDA dependencies. Published 3–60 second timings are on an H100. No compatible NVIDIA GPU was found in this workspace; those timings do not apply to its CPU. It does not document a complete character rigging pipeline. |
| [Tencent Hunyuan3D-2.1](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1) | Open-weight image-to-shape plus PBR texturing; released weights and training code. | Official requirements list 10 GB VRAM for shape, 21 GB for texture, and 29 GB combined; the tested setup uses CPython 3.10 and CUDA-enabled PyTorch. The released shape checkpoint conditions on **one image per object**; batching images is not multiview reconstruction. Review its own license rather than treating it as MIT. |
| [Tencent hosted Hy3D 3.6](https://www.tencentcloud.com/act/pro/hy3d_3-6), [API guide](https://www.tencentcloud.com/document/product/1300/86390) | Current hosted product documents text, single-image and multiview input; up to 2 million faces, 8K PBR maps, part splitting and retopology. Its product page also advertises skeletons and text/template-driven animation. | This is a hosted product, distinct from the open-weight 2.1 repository. It requires a Tencent Cloud account and API access. The generation endpoint does not by itself imply a finished rig. No configured service access is available in this project. |
| [Tripo H3.5 changelog](https://developers.tripo3d.ai/en/docs/changelog), [auto-rig API](https://developers.tripo3d.ai/en/docs/animations-rig) | December documentation recommends generation model `v3.5-20261108`, Retopology v4.0, and texture model `S-v1.0-20261209`. Rigging exports GLB/FBX; explicit model `v3.0-20260909` is recommended for humanoids. | API key required. Rigging accepts at most 100,000 faces and 150 MB, so multi-million-face generation needs reduction first. The vendor explicitly says auto-rigging does not equal bespoke hand-painted weights and does **not generate facial rigs**. Outputs have seven-day retention and must be saved locally. No configured Tripo access is available here. |
| [Adobe Mixamo](https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html) | Free with a personal Adobe ID; humanoid auto-rigging and reusable animations, including commercial-game use under the documented terms. | Needs a suitable uploaded humanoid in a neutral pose. A seated rider merged with broom, cat, bulky dress and hair is poor auto-rig input. Clothing and props need separate treatment. It does not create the character mesh from video. |
| [Reallusion AccuRig](https://actorcore.reallusion.com/auto-rig) | Free humanoid auto-rigging with joint refinement, finger setup and pose offsets; supports meshes prepared in an A/T pose. | Requires an existing character mesh. Its basic multi-mesh support does not replace separate clothing deformation or bespoke animation. No installed or connected AccuRig workflow was established here. |

The Meshy 3D plugin was discoverable, with advertised image-to-3D, rigging and video-to-motion capabilities, but **it was not installed or authenticated**. Discoverability is not working access; no Meshy asset or animation was generated for this repository.

Two integration details matter even with provider-generated assets:

- TRELLIS.2 documents that its exported GLB defaults to `OPAQUE` although the texture preserves alpha. Leaves, hair cards and similar surfaces need deliberate alpha settings after import.
- A service's maximum polygon count is an output ceiling, not a browser-performance target. A rider should use coherent deformation topology, a small material set and a measured draw budget. Additional polygons do little for an incorrect silhouette.

## Practical local character pipeline

Blender **4.3.2 is installed** in this workspace. It can author and export a skinned glTF asset without a generation provider or GPU inference. This is the most immediately available route to an editable, reproducible character, although it still requires visual art direction.

Before this research pass, `src/rider.js` built separate rigid meshes and animated them with springs. The approximation was visible in the ellipsoid face, rounded bob, rigid sleeve boundaries, segmented limbs, box-like backpack and largely symmetric cloth silhouette. Merely exporting those same pieces to GLB or attaching bones would not fix their shapes.

The local authored pass is now implemented in [`public/models/rider/`](../public/models/rider/README.md): a continuous dress/sleeve mesh, reshaped bob, soft satchel, vertex-painted materials, a 29-bone rig and baked `Hover`, `Cruise` and `Boost` clips. The checked-in GLB has 50,716 source triangles and eight material groups; its Blender source and reproducible build script are included. The procedural broom now has a compact closed straw fan with finer reeds; the cat remains procedural. See [the rider fidelity review](rider-visual-fidelity.md) for the current shape and material pass. The following sequence records the approach and remains useful for later refinements.

Implemented sequence:

1. **Compared the silhouette first.** Authored a continuous loose dress with connected sleeves, broad folds and unequal trailing hem panels. Rear and three-quarter real renders exposed an overly pointed crown and a long robe-like skirt; the crown was rounded and the hem shortened with a leftward sweep before integration.
2. **Authored surface color.** Added broad navy fabric planes, warm canvas variation, controlled hair highlights and restrained seam lines using vertex colors. A feathered toon ramp and skeleton-sharing outlines maintain the matte illustrated finish. No external character textures are needed.
3. **Built one deformation rig.** The exported character has 29 bones, including eight hem bones, 50,716 source triangles and eight shared materials. The continuous dress and sleeves are skinned; the existing broom and cat remain separate props.
4. **Baked purpose-made flight clips.** `Hover`, `Cruise` and `Boost` share a seated pose. Blender hand-target IK is baked into ordinary glTF bone animation, keeping hands on the broom without a runtime solver. Small additive head, bag and hem responses provide steering follow-through. Full cloth simulation and a facial rig were deliberately left out of this pass.
5. **Preserved the game contract.** `createRider()` still returns `group` and `update(time, inputs)`, and now also exposes `ready` and `dispose`. The saddle origin and forward `-Z` orientation are unchanged; the outer group owns flight position and banking. Repeated identical timestamps and time rewinds were verified to produce no additive quaternion drift.
6. **Kept editable sources local.** The repository includes the Blender build script, compressed `.blend` source, exported `.glb`, rear-view proof and asset manifest. Normal npm development loads the checked-in GLB without Blender or a generation account. Actual-browser checks verified skinning, all three clip weights and hand-target accuracy; gameplay integration uses the existing test suites.

The objective is a visibly closer authored character with maintainable animation. Exact recovery of the original topology, unseen face details, skin weights, lighting or motion cannot be promised from this recording. If an original source project or asset bundle becomes available, evaluating that material should take priority over further approximation.
