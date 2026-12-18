# Signal and gauge reference

These are software inputs. Availability varies by engine, software, profile, active page and shared diagnostic budget. A registered group does not establish a valid signal. Sensors shows availability. Blank CSV values, gaps and dashes represent absent evidence. A measured zero is distinct from a missing sample.

## Recorded quantities

Key | Label | CSV column or pair | Decimal places
---|---|---|---
rpm | RPM | rpm | 0
boost | BOOST | boost_bar | 3
lambda | LAMBDA | lambda | 3
iat | IAT | iat_c | 1
oil | OIL TEMP | oil_c | 1
coolant | COOLANT | coolant_c | 1
throttle | THROTTLE | throttle_pct | 1
timing | TIMING | timing_deg | 1
speed | SPEED | speed_kmh | 1
gear | GEAR | gear | 0
g | G-FORCE | g_lat,g_long | 2
hpfp | FUEL PRESS | hpfp_bar | 1
lpfp | LOW FUEL PRESS | lpfp_bar | 2
gearbox | GEARBOX TEMP | gearbox_c | 1
torque | TORQUE | torque_nm | 0
power | POWER | power_kw | 0
brake | BRAKE | brake_on | 0
ambient | OUTSIDE TEMP | ambient_c | 1
tyreP | TYRE PRESSURES | tyre_fl,tyre_fr,tyre_rl,tyre_rr | 2
tyreT | TYRE TEMPS | tyre_t_fl,tyre_t_fr,tyre_t_rl,tyre_t_rr | 0
ethanol | ENGINE ETHANOL | ethanol_pct | 1

Display units may differ from the canonical log headers. Quality and ethanol provenance are optional metadata. TRACE uses the units on its axis. The G meter shows lateral and longitudinal acceleration. Shift cues use configured RPM, with cold protection and warnings taking priority. Peak hold requires a usable current reading. Boost comparisons require both readings. Power calculated from torque and RPM is an estimate.

Datalogger converts the current boost readout and channel labels to the selected display units. It retains the raw metric history and the CSV schema above. Temperature differences use a factor of 1.8 for Fahrenheit with no offset. Relative air charge can exceed 100%. The difference between two percentage readings is in percentage points (pp). A comparison needs running RPM above 500, a request above the idle threshold and valid samples within one second of each other.

Sensors prioritizes visible engine values on the existing read timer. The second page rotates boost and lambda, air charge and timing, then fuel pressures and ethanol. The third page refreshes air charge and temperature inputs. A selected recording, pull or shared diagnostic link can limit refresh. A stale reading remains blank until a valid sample arrives. The summary covers all pages, including signals outside the current rotation.

An ethanol slot, the visible ethanol row, the Port view or a selected logging channel can request the existing DME or OBD sources even on a direct injection setup. The port injection setting describes hardware. Engine ethanol needs credible engine data. Initial zero alone is inconclusive. Fuel mix entries and simulated port injection are not sensor measurements. No direct external MOTIV/ReFlex feed, verified port-injection duty, independent oil pressure, battery voltage, per-cylinder timing correction or complete rail pressure target suite is claimed.

## Registered groups

- de.bmw.infrastructure.VehicleCondition — VehicleCondition, vehicleConditionNoCrc
- de.bmw.infotainment.KombiIF — statusRangeTankStatus
- de.bmw.infotainment.vehicle.CDS — statusEngineSpeed2, statusEngineTemperature
- de.bmw.infotainment.vehicle.CDS2 — statusLongitudinalAccelerationMassCenter, statusLateralAccelerationMassCenter
- de.bmw.infotainment.vehicle.Vehicle — statusNewCurrentUnitsStatusExt
- de.bmw.infotainment.vehicle.Vehicle2 — statusCarSpeed2, statusVehiclePartType
- de.bmw.infotainment.drivingexcitement.FES — statusSwitchDriveDynamicSport2, statusVehicleDynamicEngine, statusActualValueTorque2, statusFESVehicleDynamicSwitchHMI, fesVehicleDynamicSwitchHMI
- de.bmw.infrastructure.analytics.BasicDataSet — basicDataSet
- de.bmw.infrastructure.EnvironmentalInformation — ExteriorTemperature, UnitBN2020
- de.bmw.infotainment.vehicle.TPMS — statusTyreTemperature, statusTyrePressure, statusTargetTyrePressure
- de.bmw.infotainment.misc.MDrive — statusMSystem, dataDisplayGearbox
- de.bmw.infrastructure.VehicleInformation — statusGearboxDrive, DataPowerTrain2
- com.harman.infotainment.systemfunctions.tasu.tasu.InternalTasu — registration only
- de.bmw.powertrain.AcceleratorPedal — AngleAcceleratorPedal
- de.bmw.chassis.VehicleStabilizationManagement — StabilizationManagement
- de.bmw.infotainment.misc.ComfortFunctionIuK — statusAmbientLightInteriorColour, ambientLightInteriorColour

## Upstream candidate scaling

These are preserved candidate definitions, including units, offsets and limits where supplied. They describe decoder inputs before display conversion. They do not establish physical calibration. See qm_freshness.js, qm_sensors.js, hz_schedule.js and main.js for validity, scheduling and conversions.

### scaling

    {
      "rpm": {
        "factor": 0.25,
        "offset": 0,
        "invalid": 65535
      },
      "speed": {
        "factor": 0.015625,
        "offset": 0,
        "invalid": 65535
      },
      "accel": {
        "factor": 0.002,
        "offset": -65,
        "invalid": 65535
      },
      "ambient": {
        "factor": 0.5,
        "offset": -40,
        "invalid": 255
      },
      "engineTemp": {
        "factor": 1,
        "offset": -48,
        "invalid": 255
      },
      "gearboxTemp": {
        "factor": 1,
        "offset": -48,
        "invalid": 255,
        "note": "a value that never changes is shown as no data (some cars don't fill this field); raw values go to the log ('raw gearbox oil')"
      },
      "boost": {
        "factor": 0.01,
        "offset": 0,
        "invalid": 255,
        "note": "sport display boost; raw values go to the log ('raw FES boost')"
      },
      "torque": {
        "factor": 0.5,
        "offset": -1023.5,
        "invalid": 65535,
        "invalidFrom": 4095,
        "note": "12 bit, 0.5 Nm per bit, 0 Nm at raw 2047 (negative = engine braking), 4095 = no value. With factor 1 a running engine read as ~2047 Nm."
      },
      "tyreTemp": {
        "factor": 1,
        "offset": -40,
        "invalid": 65535,
        "note": "degrees + 40, in the car's temperature unit (deg F on a car set to Fahrenheit: main.js converts it): a G05 PHEV sent raw 53-57 on a ~10 deg C day (2.8.0 log), not deci-Kelvin. Values outside -40..150 deg C are shown as no data; the raw values go to the log ('raw tyre temperature')"
      },
      "torqueSplitRear": {
        "factor": 0.01,
        "offset": 0,
        "invalid": 65535
      },
      "tyrePress": {
        "factor": 0.1,
        "offset": 0,
        "invalidFrom": 65532,
        "note": "0.1 per bit in the car's pressure unit (bar / kPa / psi, from Vehicle.statusNewCurrentUnitsStatusExt; main.js converts it to bar). BMW x_call: raw * 0.1, valid up to 530; a car in bar sent raw 22-25 = 2.2-2.5 bar, a car in psi about 410 = 41 psi. Read as 0.1 kPa before, every tyre came out at 0.02 bar and was hidden."
      },
      "sportPct": {
        "factor": 1,
        "offset": 0,
        "invalid": 255,
        "note": "sport display power / torque in % of the car maximum; calibrate if the raw value is not 0-100"
      }
    }

### xdrive

    {
      "comment": "xDrive split straight from the transfer case unit (LMV, address 0x19), read on the Chassis page when the car's own split signal has nothing. LMV_MOMENT (22 DB32): actual torque to the front axle, signed, Nm = raw / 4 (bytes 0-1); qualifier bytes 2-3, target torque 4-5 (layout from BMW's LMV_G11 description). Split % = front torque / (engine torque x gear ratio): an estimate (no converter multiplication, no losses).",
      "front": [
        {
          "ecu": 25,
          "did": "DB32",
          "bytes": 2,
          "at": 0,
          "factor": 0.25,
          "signed": true,
          "min": -200,
          "max": 2500,
          "note": "LMV_MOMENT.ISTMOMENT, actual torque to the front axle"
        }
      ],
      "gearRatios": [
        5.0,
        3.2,
        2.143,
        1.72,
        1.313,
        1.0,
        0.823,
        0.64
      ],
      "gearRatiosNote": "ZF 8HP, 1st..8th"
    }

### dme

    {
      "comment": "Intake / fuel values from the engine unit (DME, ecu 18 = 0x12) with UDS 0x22. F4xx = the standard OBD PIDs (F40F = PID 0x0F); a candidate with \"obd\" instead of \"did\" asks for the same PID with OBD service 01 (some engine units refuse the F4xx identifiers with NRC 31). Candidates are tried in order; the first plausible one wins. value = raw * factor + offset (bar / deg C). If a tile says 'not available from this DME', add your engine's BMW-specific DID here. boost: tried in order when the sport display sends no boost (setting 'Boost from'); absolute pressure in kPa, the outside air pressure (baro) is subtracted. boostTarget / boostActual: boost pressure setpoint and actual (absolute kPa, baro subtracted), BMW DIDs first, then OBD PID 0x70; the tile only shows when the target answers. loadTarget / loadActual: requested and actual relative air charge in %. timing: OBD PID 0x0E, degrees before top dead centre. misfire: OBD service 06 monitor results (MID A2 = cylinder 1, A3 = cylinder 2 ...), tid 0C = misfires this driving cycle (0B = average of the last 10 cycles); engine units that only speak UDS are asked 0x22 F6A2... egs: gearbox temperature from the gearbox unit (EGS); give each candidate its \"ecu\". lambda: OBD PID 0x24 / 0x34 wide-range O2 sensor 1 equivalence ratio (the Dash page). throttle: accelerator pedal (PID 0x49), else throttle plate (PID 0x11), %.",
      "ecu": 18,
      "iat": [
        {
          "did": "F40F",
          "bytes": 1,
          "at": 0,
          "factor": 1,
          "offset": -40,
          "min": -40,
          "max": 150
        },
        {
          "did": "F477",
          "bytes": 1,
          "at": 1,
          "factor": 1,
          "offset": -40,
          "min": -40,
          "max": 150,
          "note": "charge air cooler temperature, bank 1 sensor 1"
        },
        {
          "obd": "0F",
          "bytes": 1,
          "at": 0,
          "factor": 1,
          "offset": -40,
          "min": -40,
          "max": 150,
          "note": "the same PID with OBD service 01, for engine units that refuse F40F with NRC 31"
        }
      ],
      "hpfp": [
        {
          "did": "F423",
          "bytes": 2,
          "at": 0,
          "factor": 0.1,
          "offset": 0,
          "min": 0,
          "max": 500,
          "note": "fuel rail gauge pressure (direct injection), 10 kPa per bit"
        },
        {
          "did": "F459",
          "bytes": 2,
          "at": 0,
          "factor": 0.1,
          "offset": -1,
          "min": 0,
          "max": 500,
          "note": "fuel rail absolute pressure, 10 kPa per bit"
        },
        {
          "obd": "23",
          "bytes": 2,
          "at": 0,
          "factor": 0.1,
          "offset": 0,
          "min": 0,
          "max": 500,
          "note": "OBD service 01 PID 0x23 (same as F423)"
        }
      ],
      "lpfp": [
        {
          "did": "58F3",
          "bytes": 2,
          "at": 0,
          "factor": 0.001,
          "offset": 0,
          "min": 0.5,
          "max": 15,
          "note": "B58 / MG1 engine unit (DME8FF_R): low pressure fuel, unfiltered raw value, 0.1 kPa per bit (ROH_NIEDERDRUCK_UNFILT)"
        },
        {
          "did": "5463",
          "bytes": 2,
          "at": 0,
          "signed": true,
          "factor": 0.001,
          "offset": 0,
          "min": 0.5,
          "max": 15,
          "note": "B58 / MG1 engine unit (DME8FF_R): low pressure fuel sensor raw value, hPa (KNDS_SENS_ROH_KS_DRUCK)"
        },
        {
          "did": "F40A",
          "bytes": 1,
          "at": 0,
          "factor": 0.03,
          "offset": 0,
          "min": 0.5,
          "max": 8,
          "note": "fuel pressure (gauge), 3 kPa per bit"
        },
        {
          "did": "F422",
          "bytes": 2,
          "at": 0,
          "factor": 0.00079,
          "offset": 0,
          "min": 0.5,
          "max": 15,
          "note": "fuel rail pressure relative to manifold, 0.079 kPa per bit"
        },
        {
          "obd": "0A",
          "bytes": 1,
          "at": 0,
          "factor": 0.03,
          "offset": 0,
          "min": 0.5,
          "max": 8,
          "note": "OBD service 01 PID 0x0A (same as F40A)"
        },
        {
          "obd": "22",
          "bytes": 2,
          "at": 0,
          "factor": 0.00079,
          "offset": 0,
          "min": 0.5,
          "max": 15,
          "note": "OBD service 01 PID 0x22 (same as F422)"
        }
      ],
      "oil": [
        {
          "obd": "5C",
          "bytes": 1,
          "at": 0,
          "factor": 1,
          "offset": -40,
          "min": -40,
          "max": 170,
          "note": "engine oil temperature, OBD service 01 PID 0x5C - only read while the car's own signal (CDS) sends none"
        },
        {
          "did": "F45C",
          "bytes": 1,
          "at": 0,
          "factor": 1,
          "offset": -40,
          "min": -40,
          "max": 170
        }
      ],
      "boost": [
        {
          "did": "F470",
          "bytes": 2,
          "at": 3,
          "factor": 0.03125,
          "offset": 0,
          "min": 20,
          "max": 600,
          "note": "OBD PID 0x70 boost pressure control: actual boost pressure sensor A (absolute), 1/32 kPa"
        },
        {
          "did": "F487",
          "bytes": 2,
          "at": 1,
          "factor": 0.03125,
          "offset": 0,
          "min": 20,
          "max": 600,
          "note": "OBD PID 0x87 intake manifold absolute pressure sensor A, 1/32 kPa"
        },
        {
          "did": "F40B",
          "bytes": 1,
          "at": 0,
          "factor": 1,
          "offset": 0,
          "min": 20,
          "max": 255,
          "note": "OBD PID 0x0B intake manifold absolute pressure, kPa (max 255 = 1.5 bar boost)"
        },
        {
          "obd": "0B",
          "bytes": 1,
          "at": 0,
          "factor": 1,
          "offset": 0,
          "min": 20,
          "max": 255,
          "note": "OBD service 01 PID 0x0B (same as F40B)"
        }
      ],
      "baro": [
        {
          "did": "F433",
          "bytes": 1,
          "at": 0,
          "factor": 1,
          "offset": 0,
          "min": 50,
          "max": 115,
          "note": "OBD PID 0x33 barometric pressure, kPa (101.3 when not available)"
        },
        {
          "obd": "33",
          "bytes": 1,
          "at": 0,
          "factor": 1,
          "offset": 0,
          "min": 50,
          "max": 115,
          "note": "OBD service 01 PID 0x33 (same as F433)"
        }
      ],
      "boostTarget": [
        {
          "did": "4AB0",
          "bytes": 2,
          "at": 0,
          "factor": 0.00390625,
          "offset": 0,
          "min": 20,
          "max": 400,
          "note": "BMW boost pressure setpoint (absolute), hPa = raw * 10 / 256"
        },
        {
          "did": "F470",
          "bytes": 2,
          "at": 1,
          "factor": 0.03125,
          "offset": 0,
          "min": 20,
          "max": 600,
          "note": "OBD PID 0x70: commanded boost pressure A (absolute), 1/32 kPa"
        },
        {
          "obd": "70",
          "bytes": 2,
          "at": 1,
          "factor": 0.03125,
          "offset": 0,
          "min": 20,
          "max": 600,
          "note": "OBD service 01 PID 0x70 (same as F470)"
        }
      ],
      "boostActual": [
        {
          "did": "580B",
          "bytes": 2,
          "at": 0,
          "factor": 0.00390625,
          "offset": 0,
          "min": 20,
          "max": 400,
          "note": "BMW boost pressure actual (absolute), hPa = raw * 10 / 256"
        },
        {
          "did": "F470",
          "bytes": 2,
          "at": 3,
          "factor": 0.03125,
          "offset": 0,
          "min": 20,
          "max": 600,
          "note": "OBD PID 0x70: boost pressure sensor A (absolute), 1/32 kPa"
        },
        {
          "obd": "70",
          "bytes": 2,
          "at": 3,
          "factor": 0.03125,
          "offset": 0,
          "min": 20,
          "max": 600,
          "note": "OBD service 01 PID 0x70 (same as F470)"
        }
      ],
      "loadTarget": [
        {
          "did": "480C",
          "bytes": 2,
          "at": 0,
          "factor": 0.0234375,
          "offset": 0,
          "min": 0,
          "max": 250,
          "note": "BMW requested relative air charge, % = raw * 0.75 / 32"
        }
      ],
      "loadActual": [
        {
          "did": "5813",
          "bytes": 1,
          "at": 0,
          "factor": 0.75,
          "offset": 0,
          "min": 0,
          "max": 191.25,
          "note": "BMW actual relative air charge, % = raw * 0.75"
        }
      ],
      "timing": [
        {
          "obd": "0E",
          "bytes": 1,
          "at": 0,
          "factor": 0.5,
          "offset": -64,
          "min": -64,
          "max": 63.5,
          "note": "OBD service 01 PID 0x0E timing advance, degrees before TDC (cylinder 1)"
        },
        {
          "did": "F40E",
          "bytes": 1,
          "at": 0,
          "factor": 0.5,
          "offset": -64,
          "min": -64,
          "max": 63.5,
          "note": "the same PID over UDS 0x22"
        }
      ],
      "misfire": {
        "tid": "0C",
        "note": "set to {} to switch off; \"ecu\" to ask another unit"
      },
      "egs": [
        {
          "ecu": 24,
          "did": "6000",
          "bytes": 1,
          "at": 0,
          "factor": 1,
          "offset": -40,
          "min": -40,
          "max": 160,
          "note": "ZF 8HP (GSZFBCE) _GETRIEBEOELTEMPERATUR, deg C + 40 (idrive7-apps PR #29, read on a G22)"
        },
        {
          "ecu": 24,
          "did": "DA12",
          "bytes": 1,
          "at": 0,
          "factor": 1,
          "offset": -48,
          "min": -40,
          "max": 160,
          "note": "gearbox unit (EGS, 0x18) transmission oil temperature, deg C + 48 (from a forum report, not confirmed on a car: only shown once it changes; the replies go to the log, \"raw EGS\")"
        }
      ],
      "lambda": [
        {
          "did": "F424",
          "bytes": 2,
          "at": 0,
          "factor": 3.05176e-05,
          "offset": 0,
          "min": 0.5,
          "max": 1.6,
          "note": "OBD PID 0x24: O2 sensor 1 (wide range) equivalence ratio = lambda, 2/65536 per bit"
        },
        {
          "obd": "24",
          "bytes": 2,
          "at": 0,
          "factor": 3.05176e-05,
          "offset": 0,
          "min": 0.5,
          "max": 1.6,
          "note": "same over OBD service 01"
        },
        {
          "did": "F434",
          "bytes": 2,
          "at": 0,
          "factor": 3.05176e-05,
          "offset": 0,
          "min": 0.5,
          "max": 1.6,
          "note": "OBD PID 0x34: O2 sensor 1 (wide range, current) equivalence ratio"
        },
        {
          "obd": "34",
          "bytes": 2,
          "at": 0,
          "factor": 3.05176e-05,
          "offset": 0,
          "min": 0.5,
          "max": 1.6,
          "note": "same over OBD service 01"
        }
      ],
      "throttle": [
        {
          "did": "F449",
          "bytes": 1,
          "at": 0,
          "factor": 0.392157,
          "offset": 0,
          "min": 0,
          "max": 100,
          "note": "OBD PID 0x49 accelerator pedal position D, %"
        },
        {
          "obd": "49",
          "bytes": 1,
          "at": 0,
          "factor": 0.392157,
          "offset": 0,
          "min": 0,
          "max": 100,
          "note": "same over OBD service 01"
        },
        {
          "did": "F411",
          "bytes": 1,
          "at": 0,
          "factor": 0.392157,
          "offset": 0,
          "min": 0,
          "max": 100,
          "note": "OBD PID 0x11 throttle position, %"
        },
        {
          "obd": "11",
          "bytes": 1,
          "at": 0,
          "factor": 0.392157,
          "offset": 0,
          "min": 0,
          "max": 100,
          "note": "same over OBD service 01"
        }
      ],
      "ethanol": [
        {
          "did": "550D",
          "bytes": 1,
          "at": 0,
          "factor": 0.39215686,
          "offset": 0,
          "min": 0,
          "max": 100,
          "note": "engine unit: alcohol in the fuel, 100/255 % per bit (PROZENT_ALK_KRST): filled when the tune feeds the DME's own ethanol value"
        },
        {
          "obd": "52",
          "bytes": 1,
          "at": 0,
          "factor": 0.39215686,
          "offset": 0,
          "min": 0,
          "max": 100,
          "note": "OBD service 01 PID 0x52 (ethanol fuel %)"
        }
      ]
    }
