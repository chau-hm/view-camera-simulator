# A2 rejected-frame investigation

This branch is for a one-time Linux Chromium experiment against the rejected source, `08ca50f1`. Keep the branch out of main. Its artifacts have no qualification authority.

The coordinate test renders unique source texel identifiers into a D24 texture. It extracts the two original observer shaders, compares them with independent integer center coordinates, and retains every cell. The changed mappings are positive and negative controls for the diagnostic.

The application test instruments a disposable copy of the rejected source. It preserves the original sparse depth draw, reads the actual full-size depth texture, and re-renders into a separate target. A matched replay, removal of the right quoin front faces, an isolated draw of those faces, and a face-ID draw distinguish a coverage difference from a source sampling error. Each map is tied to its request. The original historical archive and candidate qualification workflow are unused.

Run the commands in the branch-specific workflow to reproduce either diagnostic. The application capture intentionally changes the identities of two diagnostic producers. No artifact from this branch can serve as a qualification receipt.
