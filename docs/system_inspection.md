# Day 1 system inspection

Inspection date: **24 November 2026, Asia/Calcutta**. Scope: read-only tool availability, selected hardware metadata aur project directory. Report computer ke har possible environment ka exhaustive software inventory nahi hai.

## Operating system and hardware

| Item | Observed result | Interpretation |
| --- | --- | --- |
| OS architecture | Windows x64; runtime version 10.0.26320.0 | Windows environment confirmed |
| Registry OS fields | ProductName: Windows 10 Home Single Language; DisplayVersion: 26H2; CurrentBuild: 26320; UBR: 10022 | Raw registry values; friendly Windows edition/name independently confirm nahi hua, so conflicting branding infer nahi ki |
| CPU | AMD Ryzen 7 5825U with Radeon Graphics | Registry processor name |
| Usable physical RAM | Approximately 15.34 GiB | Windows GlobalMemoryStatusEx result; installed module capacity separately inspect nahi hui |
| Display adapter | AMD Radeon (TM) Graphics | Display-driver registry entry; AMD provider |
| GPU driver | 31.0.21924.10004 | Registry value; compute capability benchmark nahi hua |
| NVIDIA tooling | nvidia-smi absent from PATH and checked System32 location | NVIDIA/CUDA availability not established |

Planning assumption: pehla small-video inference benchmark CPU par design karein. AMD GPU acceleration assume nahi karenge; VRAM aur compatible acceleration backend verify nahi hue. CPU feasibility/FPS abhi measured nahi hai.

## Installed and callable tools

| Tool | Verified version | Evidence / location |
| --- | --- | --- |
| Python | 3.14.3 | python --version; C:\Python314\python.exe |
| Python launcher | py available | py -0p reports only Python 3.14 registered |
| pip | 25.3 | Active Python package metadata |
| Node.js | v24.14.0 | node --version; D:\Node.js\node.js__main\node.exe |
| npm | 11.12.0 | npm.cmd --version |
| Git | 2.53.0.windows.2 | git --version |
| VS Code | 1.147.0 x64 | code.cmd --version; D:\VS Code\Microsoft VS Code |

PATH mein Python ke WindowsApps aliases aur Codex bundled Node bhi dikhte hain. Is report ki versions upar diye active executables ki hain. Future commands explicit project interpreter use karenge.

VS Code extension listing mein Python, Pylance, Python Debugger, Python Environments, Jupyter, Remote WSL, Thunder Client, Live Server, Code Runner aur Error Lens present hain. Project interpreter, debugging settings aur app launch verify nahi kiye gaye.

## Missing, not detected, or not verified

| Component | Status | Exact scope |
| --- | --- | --- |
| ultralytics / YOLOv8 runtime | Not installed in active Python | Distribution metadata checked; weights not searched or downloaded |
| OpenCV | opencv-python and opencv-contrib-python not installed | Active Python only |
| PyTorch / torchvision | Not installed | Active Python only |
| NumPy | Not installed | Active Python only |
| TraCI / sumolib | Not installed | Active Python only |
| SUMO / SUMO GUI / netconvert | Not detected | PATH absent; four common install locations absent; SUMO_HOME unset |
| React / Vite / Express / Mongoose | No project installation | Project initially empty; global npm package inventory not needed for local project readiness |
| MongoDB Atlas account/cluster | Not verified | Cloud state not inspected; no credentials requested/read |
| Local mongod / mongosh | Not on PATH | Local database server is not required just to use Atlas |
| GitHub authentication / remote | Not verified | No repository existed; no login, remote creation or push performed |

Other Python environments or custom install folders may exist outside the inspected scope. "Not on PATH" ka matlab computer par kahin bhi absent hona prove nahi hota.

Python 3.14.3 ko automatically incompatible declare nahi kiya gaya. Current [PyTorch Windows documentation](https://pytorch.org/get-started/locally/) lists Python 3.10-3.14; exact Ultralytics/PyTorch/OpenCV wheel combination and project pins still need verification before approved setup. No downgrade, upgrade or alternate interpreter install was performed.

## Existing project and actions

Initial D:\Traffic-Control- System contained **zero entries, including hidden entries**. No README, source files, .git, package manifest or local AGENTS.md existed. No AGENTS.md was found at the checked drive parent either.

After inspection, the requested frontend, backend, ai-engine, simulation, docs, docs/research and docs/architecture directories were created. Documents are listed in the root README. No prior file was overwritten or deleted.

## Inspection limitations

- CIM hardware/OS queries returned access errors in the sandbox. Registry and Windows memory API supplied the reported fallback observations; permissions were not changed.
- VS Code extension listing returned names but also an EPERM error while attempting its normal logs-directory creation outside the workspace. Listed extensions are evidence of presence, not proof of a fully working VS Code session. No escalation or settings change was attempted.
- GPU inference, CUDA/ROCm support, camera access, SUMO execution, npm dependency compatibility and Atlas connectivity were not tested.
- No environment-wide variable dump, account inspection or secret-file read was performed.

## Recommended next step

Pehle architecture aur staged scope review karein. Approval ke baad exact dependency/version plan prepare karke setup permission lein; phir minimal environment validation aur one-video general-vehicle baseline par kaam karein. Emergency training ya multi-junction integration first setup step nahi hai.
