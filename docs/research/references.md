# Verified seed references

Access/check date for all entries: **24 November 2026**. Links actual online primary sources se checked hain. Yeh initial collection hai, complete bibliography nahi. Documentation research paper nahi hai; abstract review full-paper review nahi hai. Publisher acceptance not independently verified ho toh arXiv entry preprint hi label ki gayi hai.

## Research publications and preprints

### R01

**ByteTrack: Multi-Object Tracking by Associating Every Detection Box.** Yifu Zhang, Peize Sun, Yi Jiang, Dongdong Yu, Fucheng Weng, Zehuan Yuan, Ping Luo, Wenyu Liu and Xinggang Wang. arXiv:2110.06864; submitted 2021, checked version v3 revised 7 April 2022.

- Primary source: [arXiv record](https://arxiv.org/abs/2110.06864).
- Identifier: [10.48550/arXiv.2110.06864](https://doi.org/10.48550/arXiv.2110.06864).
- Checked: title, authors, submission/version metadata and abstract. Relevance: tracking association. Full text and replication pending; no benchmark transplanted into our project.

### R02

**Dynamic Prioritization of Emergency Vehicles For Self-Organizing Traffic using VTL+EV.** Subash Humagain and Roopak Sinha. Record lists IECON 2020, pages 789-794; arXiv submission dated 17 July 2021.

- Primary source: [arXiv record and abstract](https://arxiv.org/abs/2107.08232).
- Venue DOI listed by source: [10.1109/IECON43393.2020.9254313](https://doi.org/10.1109/IECON43393.2020.9254313).
- Checked: metadata, journal-reference field and abstract. Publisher full text not reviewed. Relevance: cooperative-vehicle emergency priority; does not validate our camera inputs.

### R03

**PressLight: Learning Max Pressure Control to Coordinate Traffic Signals in Arterial Network.** Hua Wei, Chacha Chen, Guanjie Zheng, Kan Wu, Vikash Gayah, Kai Xu and Zhenhui Li. KDD 2019, pages 1290-1298, according to author repository citation.

- Primary source: [author-maintained repository and citation](https://github.com/wingsweihua/presslight).
- Conference source: [KDD accepted-paper page](https://kdd.org/kdd2019/accepted-papers/view/presslight-learning-max-pressure-control-for-signalized-intersections-in-ar).
- DOI: [10.1145/3292500.3330949](https://doi.org/10.1145/3292500.3330949), corroborated in author-hosted paper metadata surfaced during search.
- Checked: author repository citation and conference abstract. Conference page uses the title variant "PressLight: Learning Max Pressure Control for Signalized Intersections in Arterial Network". Treat as same study, not two papers. Full-text experimental extraction pending.

### R04

**Microscopic Traffic Simulation using SUMO.** Pablo Alvarez Lopez, Michael Behrisch, Laura Bieker-Walz, Jakob Erdmann, Yun-Pang Flötteröd, Robert Hilbrich, Leonhard Lücken, Johannes Rummel, Peter Wagner and Evamarie Wießner. 2018 21st International Conference on Intelligent Transportation Systems (ITSC), pages 2575-2582.

- Primary bibliographic source: [SUMO official publications / citation](https://sumo.dlr.de/docs/Publications.html).
- DOI: [10.1109/ITSC.2018.8569938](https://doi.org/10.1109/ITSC.2018.8569938).
- Checked: official project citation and BibTeX metadata only. Paper full text not reviewed. Future experiments also need exact software-version citation.

### R05

**A 360-degree Multi-camera System for Blue Emergency Light Detection Using Color Attention RT-DETR and the ABLDataset.** Francisco Vacalebri-Lloret, Lucas Banchero, Jose J. Lopez and Jose M. Mossi. arXiv:2603.05058, submitted 5 March 2026.

- Primary source: [arXiv record and abstract](https://arxiv.org/abs/2603.05058).
- Identifier: [10.48550/arXiv.2603.05058](https://doi.org/10.48550/arXiv.2603.05058).
- Checked: metadata/abstract. Source says submitted to IEEE Transactions on Intelligent Vehicles; accepted publication status not established here. Relevance: emergency-light perception and domain assumptions. Full-text/data/license review pending. This source does not change our selected YOLOv8 stack.

## Official technical documentation

| ID | Source and owner | Scope actually checked |
| --- | --- | --- |
| D01 | [Ultralytics YOLOv8](https://docs.ultralytics.com/models/yolov8/) | Model family and supported task overview |
| D02 | [Ultralytics COCO class configuration](https://raw.githubusercontent.com/ultralytics/ultralytics/main/ultralytics/cfg/datasets/coco.yaml) and [dataset docs](https://docs.ultralytics.com/datasets/detect/coco/) | Standard class names; emergency-specific labels absent |
| D03 | [Ultralytics tracking documentation](https://docs.ultralytics.com/modes/track/) | Tracker interface and persistent identities; choose explicit tracker rather than evolving defaults |
| D04 | [SUMO TraCI](https://sumo.dlr.de/docs/TraCI/index.html) | TCP client/server simulation control interface |
| D05 | [SUMO Traffic Lights](https://sumo.dlr.de/docs/Simulation/Traffic_Lights.html) | Traffic programs, phase transition concepts and clearance configuration |
| D06 | [SUMO Emergency](https://sumo.dlr.de/docs/Simulation/Emergency.html) | Emergency vehicle and blue-light behavior; experimental confounding risk |
| D07 | [Node.js 24 child_process](https://nodejs.org/docs/latest-v24.x/api/child_process.html) | Async child-process spawning and stdin/stdout/stderr interfaces |
| D08 | [PyTorch Get Started Locally](https://pytorch.org/get-started/locally/) | Windows/Python guidance; exact project dependency combination not tested |
| D09 | [MongoDB Atlas](https://www.mongodb.com/docs/atlas/) | Managed database service overview; no account configuration checked |
| D10 | [Mongoose schemas](https://mongoosejs.com/docs/guide.html) | Schema/document modeling overview; no schema implemented |

Living documentation may describe newer package releases than the eventual pinned project environment. Recheck exact version-specific behavior before implementation. Online model examples can trigger downloads when executed; no example code was executed today.

## Citation integrity rules

- Author/title/identifier fields ko primary source se verify karo; unknown year, venue or DOI guess mat karo.
- Use source access date and version; a search crawl date is not the publication date.
- Numerical result record karte waqt dataset, metric definition, hardware and table/page locator include karo. Paper ka number hamare result ki tarah present nahi karna.
- Add new entries only after source verification. Current collection has five research seed entries and ten documentation groups; no completed systematic-review or reproduction claim.
