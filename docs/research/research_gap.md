# Candidate research gaps and hypotheses

Date: 24 November 2026. **No novel research gap established yet.** Humne initial primary sources screen kiye hain; exhaustive search/full-text comparative review pending hai. Neeche project directions hain, literature-wide absence claims nahi.

## Confirmed starting constraints

- Standard COCO configuration mein ambulance, fire-engine aur police-vehicle labels separate nahi hain. Yeh baseline label-set limitation hai, proof nahi ki emergency recognition par research nahi hui. [D02: class definition](https://raw.githubusercontent.com/ultralytics/ultralytics/main/ultralytics/cfg/datasets/coco.yaml).
- Emergency priority prior work exists: VTL+EV abstract connected/cooperative vehicle inputs discuss karta hai. Camera-only project ke input assumptions separately examine karne honge. [R02](https://arxiv.org/abs/2107.08232).
- Network traffic control prior work bhi exists: PressLight coordination/control background ka candidate hai. "First intelligent coordinated signal system" claim unjustified hoga. [R03: author repository](https://github.com/wingsweihua/presslight).
- Blue-light perception work exists; R05 abstract European scenes aur vehicle-mounted cameras describe karta hai. Our fixed-camera Indian-traffic use case par suitability untested hai. [R05](https://arxiv.org/abs/2603.05058).

## Testable directions

| ID | Candidate question | Why investigate | Evidence still needed | Proposed test / falsification |
| --- | --- | --- | --- | --- |
| H1 | Temporal emergency confirmation false signal activations reduce karti hai? | One-frame alerts unstable ho sakte hain; our pipeline has event-level decisions | Closest temporal emergency-detection papers and labeled negative clips | Single-frame vs temporal rule; reject useful-benefit hypothesis if fewer false activations are offset by unacceptable missed events/added delay |
| H2 | Small corridor coordination local priority se better emergency travel time deti hai without excessive ordinary delay? | Upstream green alone downstream queue solve nahi karta | Corridor/preemption papers, matched strong baselines and queue storage definitions | Same seeds/demand: local vs coordinated policy; report negative results and normal-delay trade-off |
| H3 | Observation uncertainty ko control evaluation mein include karne se policy ranking change hoti hai? | Oracle SUMO state is more complete than video estimates | Papers connecting detection error and controller performance | Perfect state vs calibrated missed/false/delayed observations; check whether ranking or effect size changes |
| H4 | Explicit recovery and request aging normal traffic starvation reduce karte hain? | Repeated emergency requests normal queues accumulate kar sakte hain | Full-text recovery/fairness strategies and multi-emergency scenarios | With/without recovery-aging on same traffic; compare maximum wait and emergency delay |
| H5 | CPU-feasible YOLOv8 setup enough observation quality deta hai for a small demo? | Available hardware suggests CPU-first validation is sensible | Real target-video runtime, input resolution, speed-accuracy data | Benchmark approved variants/settings; report feasibility failure if required quality/latency combination is not achieved |

All "why investigate" entries are design motivations; they do not assert that prior papers ignored the issue. H5 primarily engineering feasibility hai, automatically research novelty nahi.

## Provisional contribution statement

Hum ek modular, reproducible prototype evaluate kar sakte hain jo emergency-vehicle evidence, explicit uncertainty, bounded priority, corridor scheduling aur recovery ko connect karta ho. Academic contribution ki strength honest baseline comparisons, failure analysis and reproducible evidence se establish hogi. Dashboard ya existing algorithms ko combine karna alone novel algorithm establish nahi karta.

Scope manageable rakhne ke liye pehle one-video perception baseline aur one-junction control separately validate honge. Multi-junction corridor later extension hoga. Model family YOLOv8 hi rahegi unless user discusses a change.

## Gap validation checklist for later review

1. Each candidate ke closest primary studies full text padho; method and assumptions matrix mein extract karo.
2. Support aur contradict karne wale papers dono record karo; absence from one paper ko field-wide absence mat banao.
3. Define exact geography, input assumptions, network size and metric before novelty wording.
4. Supervisor/student review se select karo ki contribution reproduction, engineering integration, robustness study ya new method hai.
5. Only measured experiments ke baad result claims likho. No invented accuracy, latency, percentage improvement or "first ever" claim.

Status: H1-H5 untested; no models trained, simulations run or comparative results produced.
