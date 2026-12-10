# E08 throughput discrepancy disposition

**RQ1B1_REVIEW_READY** · **E08_STAGE_CORRESPONDENCE_QUALIFIED** · **E08_DISCREPANCY_EXPLAINED** · **AWAITING_PARENT_INTEGRATION**

The [integrated observations](05-acquisition-contract-integration.md) reproduce the following dispositions under the accepted #425 capture contract.

For the matched F06 neutral witness, the gain, independent composite reconstruction and pre-display byte intervals are consistent with a quarter-scale linear signal. Standard's final copy preserves those numeric codes in an sRGB-described canvas. The sRGB decode of those codes is the first boundary where the measured ratio materially departs from the linear-domain reference. The WebGL canvas and PNG contain the same sampled codes.

Specifically, the independently predicted (39,39,38) and (10,10,9) bytes yield 0.020223137 and 0.003013355 when decoded with sRGB and weighted for luminance. An explicit linear-to-sRGB transfer at the blit would predict approximately (109,109,108) and (56,56,53) from those final RT samples. The known-linear controls discriminate those predictions. [Stage evidence](03-f06-matched-aperture-evidence.md) · [Known-input controls](02-known-input-correspondence.md).

| Hypothesis | Disposition | Evidence and scope |
| --- | --- | --- |
| H1 Measurement-domain mismatch | SUPPORTED | Comparing the internal multiplier to decoded PNG values accounts for the observed relative difference. |
| H2 Gain on an encoded signal | REJECTED | Known input levels survive the source draw as linear numeric samples. The actual composite follows numeric gain and RGBA8 quantization. |
| H3 DOF redistribution | REJECTED | Sampled F06 far color equals source, near alpha is zero, and depth and CoC identify the same in-focus plane. This scope excludes nonuniform defocused content. |
| H4 Aperture-dependent falloff or coverage | REJECTED | The bound film and mask inputs and calculated falloff match, with unit coverage for these coordinates. |
| H5 Output transfer or interpretation | SUPPORTED | The standard copy preserves values in an sRGB-described canvas. Observed bytes reject an extra sRGB encode and explain the subsequent nonlinear decode. |
| H6 Optical throughput implementation defect | REJECTED | The proposed cause of this F06 discrepancy is inconsistent with the independently predicted gain and matched composite. A separate general product display contract or physical photometry remains outside this evidence. |

**Next action:** close the F06 research question and use these stage labels in subsequent comparisons. If proportional display-linear response becomes a product requirement, first authorize a separate review of the Standard output-color contract and visual compatibility. The current control would distinguish a proposed explicit transfer.

## Historical validation

Branch point #425 at `ff75412c9e942a277e3ab7e32a87de0208eac395` includes the RQ1-A foundation at `2a56ef05`. #422 is at `08111f74` after integrating QSP1 `17a313f3`. #425's integrated PR job passed at its reviewed stack. Its earlier standalone feature-push stack had historical profile failures. Canonical main was `e582eb023498b9bdc4b9cf396d1a2f572cdd2774`, including merged #424. The deployment freeze was in effect during that original capture. It has since ended. [#425 integrated run](https://github.com/chau-hm/view-camera-simulator/actions/runs/48341684347) · [#423](https://github.com/chau-hm/view-camera-simulator/pull/423).

Validation used 40 focused tests, two E08 and four unchanged parent browser tests, lint, TypeScript/build, production bundle inspection and diff checks. The local Affected run on the original standalone stack had 5,231 passing tests, the same 24 inherited profile failures and eight unrelated timeouts. All seven timed-out suites passed a two-worker rerun (184 tests with unchanged limits). The original broad failure remains part of the record. No new production qualification was run.
