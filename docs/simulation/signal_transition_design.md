# Signal transition design

The controller reads the running SUMO program and controlled links before sending a phase command. It compares them with the generated network, including the per-link order and the SUMO conflict matrix. Each green is already protected in the fixed-time program. The controller selects those existing phase indices and adjusts their remaining duration via TraCI. [SUMO phase and duration commands](https://sumo.dlr.de/docs/TraCI/Change_Traffic_Lights_State.html)

```mermaid
stateDiagram-v2
    [*] --> NORMAL
    NORMAL --> REQUESTED
    REQUESTED --> YELLOW_CLEARANCE: conflicting green or yellow
    REQUESTED --> ALL_RED_CLEARANCE: already all-red
    REQUESTED --> PRIORITY_GREEN: requested movement already green
    YELLOW_CLEARANCE --> ALL_RED_CLEARANCE
    ALL_RED_CLEARANCE --> PRIORITY_GREEN: clear and request still valid
    ALL_RED_CLEARANCE --> RECOVERY_TO_NORMAL: clear and request cancelled
    PRIORITY_GREEN --> RECOVERY_YELLOW: passage, timeout, or lost observation
    RECOVERY_YELLOW --> RECOVERY_ALL_RED
    RECOVERY_ALL_RED --> RECOVERY_TO_NORMAL: clear
    RECOVERY_TO_NORMAL --> NORMAL
```

| Setting | Default | Interpretation |
| --- | ---: | --- |
| Yellow | 3 s | The current protected movements change to their corresponding yellow phase. The configured minimum is 3 s. |
| All-red | 5 s | Every controlled movement is red. The configured minimum is 5 s. |
| Priority green maximum | 40 s | Starts at the verified activation time. Confirmed passage or a lost observation can end the hold early. |
| All-red extension limit | 15 s | If vehicles still occupy internal edges, the controller extends all-red in one-second decisions. At the limit it records a safety abort and stops the simulation while all-red is held. |

Each transition checks the source and destination states. A conflicting green cannot be reached directly from green or yellow. An unrecognized state or unexpected phase advance yields a safety abort. When the target movement is already green, granting priority holds that same verified phase. Before opening a new priority green after all-red, the ambulance must still match the pending movement and the junction must be clear.

Recovery follows the priority approach's yellow and all-red phases. The controller restarts the interrupted conflicting green, or the next normal green if that approach was already finishing. It advances past a phase already serviced by the priority hold. After a cancelled request it can resume the original next phase. The fixed program continues with its original phase durations from the resumed phase.

The controller evaluates at one-second simulation steps. A one-step timer guard prevents SUMO from advancing a controller-held phase before the next decision. The logged phase-change timestamps measure the actual holds. Timings and clearance checks apply to this generated simulation and were evaluated on its configured demand.
