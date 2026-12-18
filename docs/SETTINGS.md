# HEZIFIED settings

Open Settings or use the dashboard logo when the rail is hidden. Use Show all settings for expert rows. Some controls depend on another choice or on vehicle state. Adjust Appearance in demo or at a confirmed standstill. Select the layout first for its own slots and accent.

The table maps the current schema to the in-app groups. Internal values are maintained by other controls. The in-app editor owns the new presentation and recording fields to keep the generic HMI string table within budget. Origin indicates the first compared schema containing each key. A listed control is not a hardware qualification.

Group | Label and key | Origin | Default | Choices, steps or action | Conditions and units
---|---|---|---|---|---
Appearance | Dashboard layout (playLayout) | 0.2 or earlier | "phantom" | [["phantom","PHANTOM"],["apex","APEX"],["velocity","VELOCITY"],["stealth","STEALTH"],["circuit","CIRCUIT"],["drag","DRAG"],["twin","TWIN"],["trace","TRACE"],["twinpro","TWIN PRO"],["racepro","RACE PRO"]] | —
Appearance | TWIN PRO · Gauge theme (dashAccentTwinpro) | 0.3.2 | "phantom" | [["phantom","Phantom Blue"],["yellow","Motorsport Yellow"],["crimson","Crimson Red"],["purple","Midnight Purple"],["green","Acid Green"],["white","Arctic White"],["orange","Racing Orange"],["pink","Neon Pink"]] | Selected layout
Appearance | TWIN PRO · Left 1 (dashGaugeTwinpro) | 0.3.2 | "boost" | [["boost","Boost"],["oil","Engine oil"],["boostTarget","Boost target"],["peak","Peak boost"],["lambda","Lambda"],["ethanol","Engine-reported ethanol"],["throttle","Throttle"],["lpfp","Low fuel pressure"],["hpfp","High fuel pressure"],["coolant","Coolant"],["gearbox","Gearbox oil"],["iat","Intake air"],["timing","Ignition timing"],["rpm","RPM"],["speed","Road speed"],["gear","Gear"],["power","Power"],["torque","Torque"],["gLat","Lateral G"],["gLong","Longitudinal G"],["off","Off"]] | Selected layout
Appearance | TWIN PRO · Left 2 (proL2Twinpro) | 0.3.2 | "lambda" | See TWIN PRO Left 1 | Selected layout
Appearance | TWIN PRO · Left 3 (proL3Twinpro) | 0.3.2 | "ethanol" | See TWIN PRO Left 1 | Selected layout
Appearance | TWIN PRO · Left 4 (proL4Twinpro) | 0.3.2 | "throttle" | See TWIN PRO Left 1 | Selected layout
Appearance | TWIN PRO · Right 1 (dashAuxTwinpro) | 0.3.2 | "lpfp" | See TWIN PRO Left 1 | Selected layout
Appearance | TWIN PRO · Right 2 (proR2Twinpro) | 0.3.2 | "coolant" | See TWIN PRO Left 1 | Selected layout
Appearance | TWIN PRO · Right 3 (proR3Twinpro) | 0.3.2 | "oil" | See TWIN PRO Left 1 | Selected layout
Appearance | TWIN PRO · Right 4 (proR4Twinpro) | 0.3.2 | "iat" | See TWIN PRO Left 1 | Selected layout
Appearance | TWIN PRO · RPM display maximum (proRpmTwinpro) | 0.3.2 | "8000" | [["7000","7000 RPM"],["7500","7500 RPM"],["8000","8000 RPM"],["8500","8500 RPM"],["9000","9000 RPM"],["10000","10000 RPM"]] | Selected layout
Appearance | TWIN PRO · Red sector only (proRedTwinpro) | 0.3.2 | "engine" | [["engine","Follow RPM warning"],["5500","5500 RPM"],["6000","6000 RPM"],["6500","6500 RPM"],["7000","7000 RPM"],["7500","7500 RPM"],["8000","8000 RPM"],["8500","8500 RPM"],["9000","9000 RPM"]] | Selected layout
Appearance | TWIN PRO · Speed scale (mph / km/h) (proSpeedTwinpro) | 0.3.2 | "160" | [["160","160 / 257"],["180","180 / 290"],["200","200 / 322"],["220","220 / 354"]] | Selected layout
Appearance | TWIN PRO · Boost scale (psi / bar) (proBoostTwinpro) | 0.3.2 | "50" | [["20","20 / 1.38"],["30","30 / 2.07"],["40","40 / 2.76"],["50","50 / 3.45"],["60","60 / 4.14"]] | Selected layout
Appearance | TWIN PRO · Needle (proNeedleTwinpro) | 0.3.2 | "red" | [["red","Signal red"],["white","White"],["cyan","Cyan"],["phantom","Phantom Blue"],["yellow","Motorsport Yellow"],["crimson","Crimson Red"],["purple","Midnight Purple"],["green","Acid Green"],["orange","Racing Orange"],["pink","Neon Pink"]] | Selected layout
Appearance | TWIN PRO · Dial face (proFaceTwinpro) | 0.3.2 | "theme" | Follow gauge theme or any of the eight themes | Selected layout
Appearance | TWIN PRO · Telemetry text (proValueTwinpro) | 0.3.2 | "theme" | Follow gauge theme or any of the eight themes | Selected layout
Appearance | TWIN PRO · Telemetry bars (proBarTwinpro) | 0.3.2 | "theme" | Follow gauge theme or any of the eight themes | Selected layout
Appearance | TWIN PRO · Accent (proAccentTwinpro) | 0.3.2 | "theme" | Follow gauge theme or any of the eight themes | Selected layout
Appearance | TWIN PRO · Shift lights (proShiftTwinpro) | 0.3.2 | "theme" | Follow gauge theme or any of the eight themes | Selected layout
Appearance | TWIN PRO · Background (proBackgroundTwinpro) | 0.3.2 | "auto" | [["auto","Follow contrast"],["black","Black"],["dim","Dim"],["bright","Bright"]] | Selected layout
Appearance | TWIN PRO · Contrast (proThemeTwinpro) | 0.3.2 | "inherit" | [["inherit","Follow display"],["night","Night"],["day","Day"]] | Selected layout
Appearance | RACE PRO · Gauge theme (dashAccentRacepro) | 0.3.2 | "phantom" | [["phantom","Phantom Blue"],["yellow","Motorsport Yellow"],["crimson","Crimson Red"],["purple","Midnight Purple"],["green","Acid Green"],["white","Arctic White"],["orange","Racing Orange"],["pink","Neon Pink"]] | Selected layout
Appearance | RACE PRO · Left 1 (dashGaugeRacepro) | 0.3.2 | "boost" | See TWIN PRO Left 1 | Selected layout
Appearance | RACE PRO · Left 2 (proL2Racepro) | 0.3.2 | "lambda" | See TWIN PRO Left 1 | Selected layout
Appearance | RACE PRO · Left 3 (proL3Racepro) | 0.3.2 | "ethanol" | See TWIN PRO Left 1 | Selected layout
Appearance | RACE PRO · Left 4 (proL4Racepro) | 0.3.2 | "throttle" | See TWIN PRO Left 1 | Selected layout
Appearance | RACE PRO · Right 1 (dashAuxRacepro) | 0.3.2 | "lpfp" | See TWIN PRO Left 1 | Selected layout
Appearance | RACE PRO · Right 2 (proR2Racepro) | 0.3.2 | "coolant" | See TWIN PRO Left 1 | Selected layout
Appearance | RACE PRO · Right 3 (proR3Racepro) | 0.3.2 | "oil" | See TWIN PRO Left 1 | Selected layout
Appearance | RACE PRO · Right 4 (proR4Racepro) | 0.3.2 | "iat" | See TWIN PRO Left 1 | Selected layout
Appearance | RACE PRO · RPM display maximum (proRpmRacepro) | 0.3.2 | "9000" | [["7000","7000 RPM"],["7500","7500 RPM"],["8000","8000 RPM"],["8500","8500 RPM"],["9000","9000 RPM"],["10000","10000 RPM"]] | Selected layout
Appearance | RACE PRO · Red sector only (proRedRacepro) | 0.3.2 | "engine" | [["engine","Follow RPM warning"],["5500","5500 RPM"],["6000","6000 RPM"],["6500","6500 RPM"],["7000","7000 RPM"],["7500","7500 RPM"],["8000","8000 RPM"],["8500","8500 RPM"],["9000","9000 RPM"]] | Selected layout
Appearance | RACE PRO · Speed scale (mph / km/h) (proSpeedRacepro) | 0.3.2 | "160" | [["160","160 / 257"],["180","180 / 290"],["200","200 / 322"],["220","220 / 354"]] | Selected layout
Appearance | RACE PRO · Boost scale (psi / bar) (proBoostRacepro) | 0.3.2 | "50" | [["20","20 / 1.38"],["30","30 / 2.07"],["40","40 / 2.76"],["50","50 / 3.45"],["60","60 / 4.14"]] | Selected layout
Appearance | RACE PRO · Needle (proNeedleRacepro) | 0.3.2 | "red" | [["red","Signal red"],["white","White"],["cyan","Cyan"],["phantom","Phantom Blue"],["yellow","Motorsport Yellow"],["crimson","Crimson Red"],["purple","Midnight Purple"],["green","Acid Green"],["orange","Racing Orange"],["pink","Neon Pink"]] | Selected layout
Appearance | RACE PRO · Dial face (proFaceRacepro) | 0.3.2 | "theme" | Follow gauge theme or any of the eight themes | Selected layout
Appearance | RACE PRO · Telemetry text (proValueRacepro) | 0.3.2 | "theme" | Follow gauge theme or any of the eight themes | Selected layout
Appearance | RACE PRO · Telemetry bars (proBarRacepro) | 0.3.2 | "theme" | Follow gauge theme or any of the eight themes | Selected layout
Appearance | RACE PRO · Accent (proAccentRacepro) | 0.3.2 | "theme" | Follow gauge theme or any of the eight themes | Selected layout
Appearance | RACE PRO · Shift lights (proShiftRacepro) | 0.3.2 | "theme" | Follow gauge theme or any of the eight themes | Selected layout
Appearance | RACE PRO · Background (proBackgroundRacepro) | 0.3.2 | "auto" | [["auto","Follow contrast"],["black","Black"],["dim","Dim"],["bright","Bright"]] | Selected layout
Appearance | RACE PRO · Contrast (proThemeRacepro) | 0.3.2 | "inherit" | [["inherit","Follow display"],["night","Night"],["day","Day"]] | Selected layout
Appearance | Accent color (appearanceAccent) | 0.2 or earlier | "phantom" | [["phantom","Phantom Blue"],["ice","Ice Blue"],["cobalt","Cobalt"]] | —
Appearance | Display profile (displayProfile) | 0.2 or earlier | "custom" | [["custom","Custom"],["daily","Daily"],["performance","Performance"],["track","Track"],["diagnostics","Diagnostics"]] | —
Appearance | Phantom secondary gauge (dashGaugePhantom) | 0.2 or earlier | "gearbox" | [["gearbox","Gearbox temperature"],["oil","Engine oil"],["coolant","Coolant"],["iat","Intake air"],["lambda","Lambda"],["ethanol","Engine-reported ethanol"],["boostTarget","Boost target"],["throttle","Throttle"],["off","Off"],["lpfp","Low fuel pressure"],["hpfp","High fuel pressure"]] | —
Appearance | Apex secondary gauge (dashGaugeApex) | 0.2 or earlier | "gearbox" | [["gearbox","Gearbox temperature"],["oil","Engine oil"],["coolant","Coolant"],["iat","Intake air"],["lambda","Lambda"],["ethanol","Engine-reported ethanol"],["boostTarget","Boost target"],["throttle","Throttle"],["off","Off"],["lpfp","Low fuel pressure"],["hpfp","High fuel pressure"]] | —
Appearance | Velocity secondary gauge (dashGaugeVelocity) | 0.2 or earlier | "gearbox" | [["gearbox","Gearbox temperature"],["oil","Engine oil"],["coolant","Coolant"],["iat","Intake air"],["lambda","Lambda"],["ethanol","Engine-reported ethanol"],["boostTarget","Boost target"],["throttle","Throttle"],["off","Off"],["lpfp","Low fuel pressure"],["hpfp","High fuel pressure"]] | —
Appearance | Stealth secondary gauge (dashGaugeStealth) | 0.2 or earlier | "gearbox" | [["gearbox","Gearbox temperature"],["oil","Engine oil"],["coolant","Coolant"],["iat","Intake air"],["lambda","Lambda"],["ethanol","Engine-reported ethanol"],["boostTarget","Boost target"],["throttle","Throttle"],["off","Off"],["lpfp","Low fuel pressure"],["hpfp","High fuel pressure"]] | —
Appearance | Circuit secondary gauge (dashGaugeCircuit) | 0.2 or earlier | "gearbox" | [["gearbox","Gearbox temperature"],["oil","Engine oil"],["coolant","Coolant"],["iat","Intake air"],["lambda","Lambda"],["ethanol","Engine-reported ethanol"],["boostTarget","Boost target"],["throttle","Throttle"],["off","Off"],["lpfp","Low fuel pressure"],["hpfp","High fuel pressure"]] | —
Appearance | Shift indicator (shiftIndicator) | 0.2 or earlier | "segments" | [["segments","Segments"],["split","Split"],["dots","Dots"]] | —
Appearance | Display contrast (dashTheme) | 0.3 | "night" | [["night","Night"],["day","Day · high contrast"]] | —
Appearance | Startup light sweep (dashIntro) | 0.3 | "on" | [["on","On · stationary or demo"],["off","Off"]] | —
Appearance | TRACE graph (traceChannel) | 0.3 | "boost" | [["boost","Boost"],["rpm","RPM"],["lambda","Lambda"],["throttle","Throttle"],["iat","Intake air"],["ethanol","Engine ethanol"]] | —
Appearance | TRACE history (traceWindow) | 0.3 | "8" | [["4","4 seconds"],["8","8 seconds"],["12","12 seconds"]] | —
Appearance | Coolant early alert (coolantAlert) | 0.3 | "110" | [["90","90 °C"],["95","95 °C"],["100","100 °C"],["105","105 °C"],["110","110 °C"]] | —
Appearance | Gearbox early alert (gearboxAlert) | 0.3 | "115" | [["95","95 °C"],["100","100 °C"],["105","105 °C"],["110","110 °C"],["115","115 °C"]] | —
Appearance | Intake early alert (iatAlert) | 0.3 | "60" | [["40","40 °C"],["45","45 °C"],["50","50 °C"],["55","55 °C"],["60","60 °C"]] | —
Appearance | PHANTOM left gauge (dashAuxPhantom) | 0.3 | "off" | [["gearbox","Gearbox temperature"],["oil","Engine oil"],["coolant","Coolant"],["iat","Intake air"],["lambda","Lambda"],["ethanol","Engine-reported ethanol"],["boostTarget","Boost target"],["throttle","Throttle"],["off","Off"],["lpfp","Low fuel pressure"],["hpfp","High fuel pressure"]] | —
Appearance | PHANTOM accent (dashAccentPhantom) | 0.3 | "inherit" | [["inherit","Use global accent"],["phantom","Phantom Blue"],["ice","Ice Blue"],["cobalt","Cobalt"]] | —
Appearance | APEX left gauge (dashAuxApex) | 0.3 | "off" | [["gearbox","Gearbox temperature"],["oil","Engine oil"],["coolant","Coolant"],["iat","Intake air"],["lambda","Lambda"],["ethanol","Engine-reported ethanol"],["boostTarget","Boost target"],["throttle","Throttle"],["off","Off"],["lpfp","Low fuel pressure"],["hpfp","High fuel pressure"]] | —
Appearance | APEX accent (dashAccentApex) | 0.3 | "inherit" | [["inherit","Use global accent"],["phantom","Phantom Blue"],["ice","Ice Blue"],["cobalt","Cobalt"]] | —
Appearance | VELOCITY left gauge (dashAuxVelocity) | 0.3 | "off" | [["gearbox","Gearbox temperature"],["oil","Engine oil"],["coolant","Coolant"],["iat","Intake air"],["lambda","Lambda"],["ethanol","Engine-reported ethanol"],["boostTarget","Boost target"],["throttle","Throttle"],["off","Off"],["lpfp","Low fuel pressure"],["hpfp","High fuel pressure"]] | —
Appearance | VELOCITY accent (dashAccentVelocity) | 0.3 | "inherit" | [["inherit","Use global accent"],["phantom","Phantom Blue"],["ice","Ice Blue"],["cobalt","Cobalt"]] | —
Appearance | STEALTH left gauge (dashAuxStealth) | 0.3 | "off" | [["gearbox","Gearbox temperature"],["oil","Engine oil"],["coolant","Coolant"],["iat","Intake air"],["lambda","Lambda"],["ethanol","Engine-reported ethanol"],["boostTarget","Boost target"],["throttle","Throttle"],["off","Off"],["lpfp","Low fuel pressure"],["hpfp","High fuel pressure"]] | —
Appearance | STEALTH accent (dashAccentStealth) | 0.3 | "inherit" | [["inherit","Use global accent"],["phantom","Phantom Blue"],["ice","Ice Blue"],["cobalt","Cobalt"]] | —
Appearance | CIRCUIT left gauge (dashAuxCircuit) | 0.3 | "off" | [["gearbox","Gearbox temperature"],["oil","Engine oil"],["coolant","Coolant"],["iat","Intake air"],["lambda","Lambda"],["ethanol","Engine-reported ethanol"],["boostTarget","Boost target"],["throttle","Throttle"],["off","Off"],["lpfp","Low fuel pressure"],["hpfp","High fuel pressure"]] | —
Appearance | CIRCUIT accent (dashAccentCircuit) | 0.3 | "inherit" | [["inherit","Use global accent"],["phantom","Phantom Blue"],["ice","Ice Blue"],["cobalt","Cobalt"]] | —
Appearance | DRAG secondary gauge (dashGaugeDrag) | 0.3 | "gearbox" | [["gearbox","Gearbox temperature"],["oil","Engine oil"],["coolant","Coolant"],["iat","Intake air"],["lambda","Lambda"],["ethanol","Engine-reported ethanol"],["boostTarget","Boost target"],["throttle","Throttle"],["off","Off"],["lpfp","Low fuel pressure"],["hpfp","High fuel pressure"]] | —
Appearance | DRAG left gauge (dashAuxDrag) | 0.3 | "off" | [["gearbox","Gearbox temperature"],["oil","Engine oil"],["coolant","Coolant"],["iat","Intake air"],["lambda","Lambda"],["ethanol","Engine-reported ethanol"],["boostTarget","Boost target"],["throttle","Throttle"],["off","Off"],["lpfp","Low fuel pressure"],["hpfp","High fuel pressure"]] | —
Appearance | DRAG accent (dashAccentDrag) | 0.3 | "inherit" | [["inherit","Use global accent"],["phantom","Phantom Blue"],["ice","Ice Blue"],["cobalt","Cobalt"]] | —
Appearance | TWIN secondary gauge (dashGaugeTwin) | 0.3 | "gearbox" | [["gearbox","Gearbox temperature"],["oil","Engine oil"],["coolant","Coolant"],["iat","Intake air"],["lambda","Lambda"],["ethanol","Engine-reported ethanol"],["boostTarget","Boost target"],["throttle","Throttle"],["off","Off"],["lpfp","Low fuel pressure"],["hpfp","High fuel pressure"]] | —
Appearance | TWIN left gauge (dashAuxTwin) | 0.3 | "off" | [["gearbox","Gearbox temperature"],["oil","Engine oil"],["coolant","Coolant"],["iat","Intake air"],["lambda","Lambda"],["ethanol","Engine-reported ethanol"],["boostTarget","Boost target"],["throttle","Throttle"],["off","Off"],["lpfp","Low fuel pressure"],["hpfp","High fuel pressure"]] | —
Appearance | TWIN accent (dashAccentTwin) | 0.3 | "inherit" | [["inherit","Use global accent"],["phantom","Phantom Blue"],["ice","Ice Blue"],["cobalt","Cobalt"]] | —
Appearance | TRACE secondary gauge (dashGaugeTrace) | 0.3 | "gearbox" | [["gearbox","Gearbox temperature"],["oil","Engine oil"],["coolant","Coolant"],["iat","Intake air"],["lambda","Lambda"],["ethanol","Engine-reported ethanol"],["boostTarget","Boost target"],["throttle","Throttle"],["off","Off"],["lpfp","Low fuel pressure"],["hpfp","High fuel pressure"]] | —
Appearance | TRACE left gauge (dashAuxTrace) | 0.3 | "off" | [["gearbox","Gearbox temperature"],["oil","Engine oil"],["coolant","Coolant"],["iat","Intake air"],["lambda","Lambda"],["ethanol","Engine-reported ethanol"],["boostTarget","Boost target"],["throttle","Throttle"],["off","Off"],["lpfp","Low fuel pressure"],["hpfp","High fuel pressure"]] | —
Appearance | TRACE accent (dashAccentTrace) | 0.3 | "inherit" | [["inherit","Use global accent"],["phantom","Phantom Blue"],["ice","Ice Blue"],["cobalt","Cobalt"]] | —
Boost light | Boost light (ambient light follows boost) (ambientBoost) | QM | false | "bool" | —
Boost light | Boost light: peak colour at the shift point (ambientShift) | QM | true | "bool" | {"when":{"ambientBoost":[true]}}
Boost light | Boost colour from (ambientFrom) | QM | "50" | [["15","15 % of the boost gauge (about 5 psi)"],["25","25 % (about 9 psi)"],["35","35 % (about 13 psi)"],["50","Half (about 18 psi)"],["65","65 % (about 24 psi)"]] | {"when":{"ambientBoost":[true]}}
Boost light | Boost colour (number in the car's ambient menu) (ambientBoostColour) | QM | "2" | [["1","Colour 1"],["2","Colour 2"],["3","Colour 3"],["4","Colour 4"],["5","Colour 5"],["6","Colour 6"],["7","Colour 7"],["8","Colour 8"],["9","Colour 9"],["10","Colour 10"],["11","Colour 11"],["12","Colour 12"]] | {"when":{"ambientBoost":[true]}}
Boost light | Peak / shift colour (number in the car's ambient menu) (ambientPeakColour) | QM | "3" | [["1","Colour 1"],["2","Colour 2"],["3","Colour 3"],["4","Colour 4"],["5","Colour 5"],["6","Colour 6"],["7","Colour 7"],["8","Colour 8"],["9","Colour 9"],["10","Colour 10"],["11","Colour 11"],["12","Colour 12"]] | {"when":{"ambientBoost":[true]}}
Cabin light | Cabin light (any colour on the ambient light) (cabinMode) | QM | "off" | [["off","Off · the car's own"],["solid","One colour"],["zones","Zones: dash, doors, floor, console"],["breathing","Breathing"],["rainbow","Rainbow"],["cycle","Colour cycle"],["fade","Fade colour 1 to 2"],["wave","Colour wave"],["flash","Flashing"],["police","Police (parked)"],["boost","Boost: colour 1 to red"]] | —
Cabin light | Cabin light brightness (cabinBright) | QM | "100" | [["25","25 %"],["50","50 %"],["75","75 %"],["100","100 %"]] | —
Cabin light | Cabin light speed (moving modes) (cabinSpeed) | QM | "normal" | [["slow","Slow"],["normal","Normal"],["fast","Fast"]] | —
Cabin light | Boost mode: red flash at the shift point (cabinShift) | QM | true | "bool" | —
Cabin light | Christmas easter egg: cabin light red and white (cabinXmas) | QM | true | "bool" | —
Cabin light | Cabin light colour order (if red shows as blue) (cabinOrder) | QM | "rgb" | [["rgb","Normal (red, green, blue)"],["bgr","Swapped (blue, green, red)"]] | —
Cabin light | Colour 1 (cabinColour) | QM | "1" | [["1","HEZIFIED Gold"],["2","Red"],["3","Orange"],["4","Yellow"],["5","Lime"],["6","Green"],["7","Cyan"],["8","Ice blue"],["9","Blue"],["10","Purple"],["11","Pink"],["12","White"]] | —
Cabin light | Colour 2 (fade) (cabinColour2) | QM | "9" | [["1","HEZIFIED Gold"],["2","Red"],["3","Orange"],["4","Yellow"],["5","Lime"],["6","Green"],["7","Cyan"],["8","Ice blue"],["9","Blue"],["10","Purple"],["11","Pink"],["12","White"]] | —
Cabin light | Zone: dash (cabinDash) | QM | "1" | [["1","HEZIFIED Gold"],["2","Red"],["3","Orange"],["4","Yellow"],["5","Lime"],["6","Green"],["7","Cyan"],["8","Ice blue"],["9","Blue"],["10","Purple"],["11","Pink"],["12","White"]] | —
Cabin light | Zone: doors (cabinDoors) | QM | "9" | [["1","HEZIFIED Gold"],["2","Red"],["3","Orange"],["4","Yellow"],["5","Lime"],["6","Green"],["7","Cyan"],["8","Ice blue"],["9","Blue"],["10","Purple"],["11","Pink"],["12","White"]] | —
Cabin light | Zone: floor (footwells, pockets) (cabinFloor) | QM | "2" | [["1","HEZIFIED Gold"],["2","Red"],["3","Orange"],["4","Yellow"],["5","Lime"],["6","Green"],["7","Cyan"],["8","Ice blue"],["9","Blue"],["10","Purple"],["11","Pink"],["12","White"]] | —
Cabin light | Zone: console (cabinConsole) | QM | "7" | [["1","HEZIFIED Gold"],["2","Red"],["3","Orange"],["4","Yellow"],["5","Lime"],["6","Green"],["7","Cyan"],["8","Ice blue"],["9","Blue"],["10","Purple"],["11","Pink"],["12","White"]] | —
Car & safety | Share the engine unit with a tool on the OBD port (MHD, BM3 adapter) (obdShare) | QM | "auto" | [["auto","Auto · read less once another tool is seen"],["on","Always share · read gently"],["off","Never · read at full speed"]] | —
Car & safety | While an OBD tool uses the engine unit: stop the other apps' car work (obdStopOthers) | QM | "on" | [["on","On · other apps pause, HEZIFIED goes on gently"],["off","Off"]] | {"when":{"obdShare":["auto","on"]}}
Car & safety | Stop all apps (press again to resume) (stopAll) | QM | false | true | —
Car & safety | Share an anonymous install count with HEZIFIED (only the version and iDrive 7 / 8, once a day) (statsShare) | QM | "off" | [["on","On"],["off","Off · nothing is sent"]] | —
Cluster | Cluster widget (HEZIFIED Boost) (clusterWidget) | QM | "off" | [["off","Off"],["on","On"]] | —
Cluster | Cluster widget shows (clusterMode) | QM | "menu" | [["always","By itself · stays after drive mode changes"],["menu","When picked in the cluster's widget menu"]] | {"when":{"clusterWidget":["on"]}}
Cluster | Cluster widget size (clusterSize) | QM | "compact" | [["compact","Compact · the middle only"],["wide","Wide · a third bigger (experimental)"],["big","Big · all the space between the gauges"],["panorama","Panorama · layout 4 only (experimental)"]] | {"when":{"clusterWidget":["on"]}}
Cluster | Cluster layout (where the big widget sits) (clusterLayout) | QM | "auto" | [["auto","Auto · follows the driving mode (Sport: the sport layout)"],["normal","Always the normal layout"],["sport","Always the sport / M layout"]] | {"when":{"clusterSize":["big"]}}
Cluster | Cluster background behind the widget (test: needs the HEZIFIED cluster backgrounds tool from the Store) (clusterBg) | QM | "default" | [["default","As now"],["art","The cluster's artwork"],["black1","Black 1"],["black4","Black 4"],["black5","Black 5"],["black6","Black 6"]] | {"when":{"clusterWidget":["on"]}}
Cluster | iDrive 7: the whole cluster in HEZIFIED's design (clusterTheme7) | QM | "car" | [["hezified","HEZIFIED · cockpit"],["hez_phantom","PHANTOM"],["hez_apex","APEX"],["hez_velocity","VELOCITY"],["hez_stealth","STEALTH"],["hez_circuit","CIRCUIT"],["qm","HEZIFIED race dash · tacho and data rows"],["ring","HEZIFIED ring · rev ring, boost and throttle arcs"],["dials","HEZIFIED dials · gold speed and rev dials"],["car","The car's own cluster"],["hez_drag","DRAG"],["hez_twin","TWIN"],["hez_trace","TRACE"],["hez_twinpro","TWIN PRO"],["hez_racepro","RACE PRO"]] | —
Cluster | Cluster widget design (clusterDesign) | QM | "hezified" | [["hezified","HEZIFIED · performance cockpit"],["hez_phantom","PHANTOM"],["hez_apex","APEX"],["hez_velocity","VELOCITY"],["hez_stealth","STEALTH"],["hez_circuit","CIRCUIT"],["classic","Classic · boost bar (as it came)"],["gauge","Round gauge"],["digital","Digital · big number"],["race","Race · big gear, shift lights"],["hez_drag","DRAG"],["hez_twin","TWIN"],["hez_trace","TRACE"],["hez_twinpro","TWIN PRO"],["hez_racepro","RACE PRO"]] | {"when":{"clusterWidget":["on"]}}
Cluster | Cluster top strip (over the map): HEZIFIED shift lights (clusterGuide) | QM | "off" | [["off","Off"],["shift","Shift lights only (when revving)"],["full","Full: shift lights, boost, oil, intake, HEZIFIED (with the widget off)"]] | —
Cluster | Boost effects (glow, shake, blow-off) (boostFx) | QM | true | "bool" | {"when":{"clusterWidget":["on"]}}
Cluster | Cluster: HEZIFIED logo at start-up (popupStart) | QM | false | "bool" | —
Cluster | Cluster: warnings (popups) | QM | false | "bool" | —
Cluster | Warning: overboost (popupBoost) | QM | true | "bool" | {"when":{"popups":[true]}}
Cluster | Warning: oil / coolant hot (popupHot) | QM | true | "bool" | {"when":{"popups":[true]}}
Cluster | Warning: revving with cold oil (popupWarmup) | QM | true | "bool" | {"when":{"popups":[true]}}
Exhaust & tune | Exhaust flap (arm) | QM | "off" | [["off","Disarmed · simulated (safe)"],["on","Armed · moves the real flap"]] | —
Exhaust & tune | Tune on the engine unit (platform) | QM | "auto" | [["auto","Stock / detect"],["mhd","MHD flash (flap through MHD, holds while driving)"]] | —
Exhaust & tune | Hold Open / Close (hold) | QM | "on" | [["on","On · sent again every 15 s"],["off","Off · the car takes over after ~20 s"]] | {"when":{"arm":["on"]}}
Exhaust & tune | Changing the car's driving mode gives the flap back to the car (flapHandback) | QM | "on" | [["on","On · OPEN / CLOSE end at a mode change"],["off","Off · OPEN / CLOSE stay until OEM"]] | {"when":{"arm":["on"]}}
Exhaust & tune | Close: hand back to the car above (closeLimit) | QM | "4000" | [["2500","2,500 rpm"],["3000","3,000 rpm"],["3500","3,500 rpm"],["4000","4,000 rpm"],["4500","4,500 rpm"],["5000","5,000 rpm"],["5500","5,500 rpm"],["off","Never (not recommended)"]] | {"when":{"arm":["on"]}}
Exhaust & tune | Tuning software (MHD map, Max Cooling) (tuner) | QM | "off" | [["off","Off · nothing is sent (safe)"],["mhd","MHD · map switch, Max Cooling"]] | —
Fuel mix | Fuel mix page: E85 blend calculator (flexBlend) | QM | false | "bool" | —
Fuel mix | Fuel tank size (tankSize) | QM | 60 | [40,42,45,50,52,55,57,59,60,63,65,68,70,74,78,80,85,90,100] | {"when":{"flexBlend":[true]},"unit":"l"}
Fuel mix | Ethanol in the station's E85 (e85Share) | QM | 85 | [50,55,60,65,70,75,80,85,90,95,100] | {"when":{"flexBlend":[true]},"unit":"%"}
Fuel mix | Ethanol in the pump fuel (pumpShare) | QM | "10" | [["0","None (E0)"],["5","E5"],["10","E10"],["15","E15"]] | {"when":{"flexBlend":[true]}}
Gauges | Boost gauge max (boostMax) | QM | "2.55" | [["2.55","2.55 bar / 37 psi"],["2.0","2.0 bar / 30 psi"],["2.5","2.5 bar / 36 psi"],["3.0","3.0 bar / 44 psi"],["3.5","3.5 bar / 50 psi"]] | —
Gauges | Cold engine: rpm bar faded yellow from the cold limit to the redline (coldZone) | QM | true | "bool" | —
Gauges | Engine (engine) | QM | "auto" | [["auto","Auto (from the car)"],["diesel","Diesel"],["petrol","Petrol"]] | —
Gauges | Redline (redline) | QM | 0 | [0,4000,4500,5000,5500,5800,6000,6200,6500,6800,7000,7200,7500,7800,8000,8500,9000] | {"unit":"rpm","labels":{"0":"Auto"},"reset":1}
Gauges | Rev scale up to (rpmScale) | QM | 0 | [0,5000,6000,7000,8000,9000,10000] | {"unit":"rpm","labels":{"0":"Auto"}}
Gauges | Max power (100% on sport display) (maxPower) | QM | 215 | [100,120,135,140,150,160,170,185,190,200,215,230,240,250,260,275,285,300,320,340,360,375,390,405,420,450,460,480,500,530,550,600] | {"unit":"kW","units":{"hp":{"unit":"hp","mul":1.34102},"ps":{"unit":"PS","mul":1.35962}},"unitBy":"powerUnit"}
Gauges | Torque gauge max (maxTorqueKgm) | QM | 100 | [20,25,30,40,50,60,80,100] | {"when":{"torqueUnit":"kgm"},"unit":"kgm"}
Gauges | Power from (powerSource) | QM | "sport" | [["sport","Sport display"],["calc","Torque x rpm"]] | —
Gauges | Oil temp warning (oilWarn) | QM | 125 | [110,115,120,125,130,135] | {"unit":"°C","units":{"f":{"unit":"°F","mul":1.8,"add":32}},"unitBy":"tempUnit"}
Gauges | G-force circle: swap accel / brake (brake on top) (flipLong) | QM | false | "bool" | —
Gauges | M-Track (or similar) module: S while S / M flickers (programSteady) | QM | false | "bool" | —
Gauges | Show peak markers (peaks) | QM | true | "bool" | —
Gauges | Peak hold (peakHold) | QM | 15 | [5,10,15,30,60] | {"unit":"s"}
Gauges | xDrive card (xdrive) | QM | "auto" | [["auto","Auto"],["on","Show"],["off","Hide (RWD)"]] | —
Gauges | Boost from (boostSource) | QM | "auto" | [["auto","Auto (first that works)"],["fes","Sport display"],["dme","Engine unit (OBD)"]] | —
HUD | Head-up display (experimental) (hud) | QM | "off" | [["off","Off"],["on","On"],["test","Test grid"]] | —
HUD | HUD: RPM bar (shift light) (hudShift) | QM | true | "bool" | {"when":{"hud":["on"]}}
HUD | HUD: boost (bar and number) (hudBoost) | QM | true | "bool" | {"when":{"hud":["on"]}}
HUD | HUD: oil / coolant / gearbox (hudTemps) | QM | true | "bool" | {"when":{"hud":["on"]}}
HUD | HUD: HEZIFIED logo (hudLogo) | QM | true | "bool" | {"when":{"hud":["on"]}}
HUD | HUD: logo text grows with boost (hudGrow) | QM | true | "bool" | {"when":{"hud":["on"]}}
Light show | Light show (private property only, parked) (lightsEnable) | QM | false | "bool" | —
Light show | Light show: rest after each run (lightsRest) | QM | "normal" | [["normal","As long as the run (10-30 s)"],["medium","Up to 20 s"],["short","10 s"]] | {"when":{"lightsEnable":[true]}}
Light show | Light show: most flashing in 10 minutes (lightsBudget) | QM | "2" | [["2","2 min (safest)"],["3","3 min"],["4","4 min"],["5","5 min"]] | {"when":{"lightsEnable":[true]}}
Live view | Port injection fitted? (portInjection) | QM | "none" | [["none","Not fitted · direct injection only"],["fitted","Fitted · port data source currently unsupported"]] | —
Page tiles | Boost (showBoost) | QM | "auto" | [["auto","Auto"],["on","Show"],["off","Hide"]] | —
Page tiles | Gearbox oil temperature (showGearbox) | QM | "auto" | [["auto","Auto"],["on","Show"],["off","Hide"]] | —
Page tiles | Gearbox temperature (EGS) (showEgs) | QM | "auto" | [["auto","Auto"],["on","Show"],["off","Hide"]] | —
Page tiles | Intake air temperature (showIat) | QM | "auto" | [["auto","Auto"],["on","Show"],["off","Hide"]] | —
Page tiles | High pressure fuel (showHpfp) | QM | "auto" | [["auto","Auto"],["on","Show"],["off","Hide"]] | —
Page tiles | Low pressure fuel (showLpfp) | QM | "auto" | [["auto","Auto"],["on","Show"],["off","Hide"]] | —
Page tiles | Ignition timing (showTiming) | QM | "auto" | [["auto","Auto"],["on","Show"],["off","Hide"]] | —
Page tiles | Boost target vs actual (showBoostCtl) | QM | "auto" | [["auto","Auto"],["on","Show"],["off","Hide"]] | —
Page tiles | Air charge req. vs actual (showLoad) | QM | "auto" | [["auto","Auto"],["on","Show"],["off","Hide"]] | —
Page tiles | Misfire counter (showMisfire) | QM | "auto" | [["auto","Auto"],["on","Show"],["off","Hide"]] | —
Page tiles | Tyre card (showTyres) | QM | "auto" | [["auto","Auto"],["on","Show"],["off","Hide"]] | —
Page tiles | Tyre temperatures (showTyreTemp) | QM | "auto" | [["auto","Auto"],["on","Show"],["off","Hide"]] | —
Recording | Auto-record pulls (logAuto) | QM | false | "bool" | —
Recording | Auto-record above (at full throttle) (logAutoRpm) | QM | "4000" | [["3000","3,000 rpm"],["3500","3,500 rpm"],["4000","4,000 rpm"],["4500","4,500 rpm"],["5000","5,000 rpm"]] | {"when":{"logAuto":[true]}}
Recording | Pull Report: grade every full-throttle pull (pullCoach) | QM | true | "bool" | —
Recording | Show the report on the cluster after a pull (pullPopup) | QM | true | "bool" | {"when":{"pullCoach":[true]}}
Recording | Ghost: race your best pull in each gear (pullGhost) | QM | true | "bool" | {"when":{"pullCoach":[true]}}
Recording | Clear my best pulls (pullReset) | QM | false | "bool" | —
Recording | CSV quality columns (logQuality) | 0.3 | "off" | [["off","Original columns"],["on","Include quality and ethanol source"]] | —
Screen & units | Start page (page) | QM | "qm" | [["qm","Dash"],["exhaust","Exhaust & Tune"],["live","Live view"],["thermal","Thermals"],["fuel","Fuel & ignition"],["logger","Datalogger"],["tune","Tune Analyser"],["faults","Fault codes"],["sensors","Sensors"]] | {"aliases":{"engine":"live"}}
Screen & units | Temperature unit (tempUnit) | QM | "c" | [["c","Celsius"],["f","Fahrenheit"]] | {"aliases":{"C":"c","F":"f"}}
Screen & units | Pressure unit (pressUnit) | QM | "psi" | [["bar","bar"],["psi","psi"],["kpa","kPa"]] | —
Screen & units | Speed unit (speedUnit) | QM | "kmh" | [["kmh","km/h"],["mph","mph"]] | —
Screen & units | Power unit (powerUnit) | QM | "kw" | [["kw","kW"],["hp","hp"],["ps","PS"]] | —
Screen & units | Torque unit (torqueUnit) | QM | "nm" | [["nm","Nm"],["lbft","lb-ft"],["kgm","kgm"]] | —
Screen & units | Use the whole screen (Dash full width, side panels on the other pages) (dashFull) | QM | true | "bool" | —
Screen & units | Page menu down the left with the logo (off: tabs along the top) (sideNav) | QM | true | "bool" | —
Screen & units | Logo glow sweep in the page menu (logoSweep) | QM | true | "bool" | —
Internal | Colour theme (theme) | QM | "qm_gold" | [["qm_gold","HEZIFIED Gold"],["m_red","M Red"],["m_tricolour","M Tricolour"],["ice","Ice White"],["amber","Night Amber"]] | —
Steering wheel | Cancel-key shortcut (hold cruise Cancel) (wheelHold) | QM | "off" | [["off","Off"],["on","On"],["learn","Learn the key (if On doesn't react)"]] | —
Steering wheel | Holding Cancel does (wheelAction) | QM | "flap" | [["flap","Exhaust open / back to the car"],["flapClose","Exhaust closed / back to the car"],["flapCycle","Exhaust car → open → closed"],["map","MHD map A / map B"],["sport","Sport mode on / back to the mode before (experimental)"],["log","Datalogger: start / stop recording"],["logMark","Datalogger: mark this moment (starts recording if off)"],["cooling","MHD Max Cooling on / off"],["cabin","Cabin light on / off"],["boostLight","Boost light on / off"],["clusterWidget","Cluster widget on / off"],["hud","Head-up display on / off"]] | {"when":{"wheelHold":["on","learn"]}}
Steering wheel | How long to hold (wheelHoldMs) | QM | "2000" | [["2000","2 s"],["3000","3 s"],["4000","4 s"]] | {"when":{"wheelHold":["on","learn"]}}
Steering wheel | MHD map A (wheelMapA) | QM | "1" | [["1","Map 1"],["2","Map 2"],["3","Map 3"],["4","Map 4"]] | {"when":{"wheelAction":["map"]}}
Steering wheel | MHD map B (wheelMapB) | QM | "2" | [["1","Map 1"],["2","Map 2"],["3","Map 3"],["4","Map 4"]] | {"when":{"wheelAction":["map"]}}
Internal | Ethanol in the tank now (mixNow) | QM | 10 | "number" | {"unit":"%"}
Internal | Target ethanol (mixTarget) | QM | 30 | "number" | {"unit":"%"}
System | Show all settings (also the rarely used ones) (advanced) | QM | false | "bool" | —
System | Speed display rate (speedRate) | QM | 10 | [3,5,10,15,30,60] | {"when":{"advanced":true},"unit":"fps","reset":1}
System | Screen layout (layout) | QM | "full" | [["full","Full screen"],["standard","Standard"]] | —
System | Renderer (renderer) | QM | "auto" | [["auto","GPU 60 fps (default)"],["software","Software"]] | —
System | Demo data (demo) | QM | "auto" | [["auto","Auto"],["on","Always"],["off","Never"]] | —
Appearance | Dashboard motion (dashMotion) | 0.3.1 | "full" | [["full","Full"],["reduced","Reduced"]] | —
System | Save local beta feedback (betaFeedback) | 0.3.1 | false | "bool" | —
System | Session mode (restart app) (vehicleSession) | 0.3.1 | "isolated" | [["isolated","Isolated demo"],["vehicle","Vehicle session"]] | —
