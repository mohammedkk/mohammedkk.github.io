"""University course material for the library, gathered by scripts/library_fetch.py.

MIT: every line is a course on MIT OpenCourseWare (CC BY-NC-SA 4.0). N lecture notes, P problem sets, E exams (each with its
solutions when MIT gives them), T the open textbook. The separate PDFs of one kind become one book with a contents list.
KUP: Tony R. Kuphaldt's question-and-answer worksheets and theory modules (CC BY 4.0), grouped by topic.
WEB: single books at their authors' own addresses."""
MIT = [   # file prefix, course address on ocw.mit.edu, kinds
    ("mit-6002", "6-002-circuits-and-electronics-spring-2007", "NPE"), ("mit-6071", "6-071j-introduction-to-electronics-signals-and-measurement-spring-2006", "NPE"),
    ("mit-6012-2009", "6-012-microelectronic-devices-and-circuits-fall-2009", "NPE"), ("mit-6012-2005", "6-012-microelectronic-devices-and-circuits-fall-2005", "NPE"),
    ("mit-6301", "6-301-solid-state-circuits-fall-2010", "NPE"), ("mit-6331", "6-331-advanced-circuit-techniques-spring-2002", "P"),
    ("mit-6101", "6-101-introductory-analog-electronics-laboratory-spring-2007", "PE"), ("mit-6374", "6-374-analysis-and-design-of-digital-integrated-circuits-fall-2003", "PE"),
    ("mit-6776", "6-776-high-speed-communication-circuits-spring-2005", "NPE"), ("mit-6007", "6-007-electromagnetic-energy-from-motors-to-lasers-spring-2011", "NP"),
    ("mit-6720", "6-720j-integrated-microelectronic-devices-spring-2007", "NPE"), ("mit-6730", "6-730-physics-for-solid-state-applications-spring-2003", "N"),
    ("mit-6111", "6-111-introductory-digital-systems-laboratory-spring-2006", "NPE"), ("mit-6004", "6-004-computation-structures-spring-2009", "NPE"),
    ("mit-6004-2017", "6-004-computation-structures-spring-2017", "P"), ("mit-6823", "6-823-computer-system-architecture-fall-2005", "NPE"),
    ("mit-6013", "6-013-electromagnetics-and-applications-spring-2009", "TPE"), ("mit-6641", "6-641-electromagnetic-fields-forces-and-motion-spring-2009", "NPE"),
    ("mit-haus-melcher", "res-6-001-electromagnetic-fields-and-energy-spring-2008", "TP"), ("mit-zahn", "res-6-002-electromagnetic-field-theory-a-problem-solving-approach-spring-2008", "T"),
    ("mit-woodson-melcher", "res-6-003-electromechanical-dynamics-spring-2009", "T"), ("mit-6685", "6-685-electric-machines-fall-2013", "NPE"),
    ("mit-6061", "6-061-introduction-to-electric-power-systems-spring-2011", "PE"), ("mit-6334", "6-334-power-electronics-spring-2007", "NP"),
    ("mit-6302", "6-302-feedback-systems-spring-2007", "NPE"), ("mit-6241", "6-241j-dynamic-systems-and-control-spring-2011", "TPE"),
    ("mit-2004", "2-004-dynamics-and-control-ii-spring-2008", "NP"), ("mit-214", "2-14-analysis-and-design-of-feedback-control-systems-spring-2014", "P"),
    ("mit-1606", "16-06-principles-of-automatic-control-fall-2012", "NP"), ("mit-1630", "16-30-feedback-control-systems-fall-2010", "NP"),
    ("mit-6450", "6-450-principles-of-digital-communications-i-fall-2006", "NPE"), ("mit-6451", "6-451-principles-of-digital-communication-ii-spring-2005", "NPE"),
    ("mit-602", "6-02-introduction-to-eecs-ii-digital-communication-systems-fall-2012", "TPE"), ("mit-6011", "6-011-introduction-to-communication-control-and-signal-processing-spring-2010", "TE"),
    ("mit-6003", "6-003-signals-and-systems-fall-2011", "NPE"), ("mit-oppenheim", "res-6-007-signals-and-systems-spring-2011", "NP"),
    ("mit-6263", "6-263j-data-communication-networks-fall-2002", "NP"), ("mit-6829", "6-829-computer-networks-fall-2002", "NP"),
    ("mit-6661", "6-661-receivers-antennas-and-signals-spring-2003", "NP"), ("mit-60001", "6-0001-introduction-to-computer-science-and-programming-in-python-fall-2016", "N"),
    ("mit-6096", "6-096-introduction-to-c-january-iap-2011", "NP"), ("mit-6087", "6-087-practical-programming-in-c-january-iap-2010", "NP"),
    ("mit-1801", "18-01sc-single-variable-calculus-fall-2010", "NPE"), ("mit-1802", "18-02sc-multivariable-calculus-fall-2010", "NPE"),
    ("mit-1803", "18-03sc-differential-equations-fall-2011", "NPE"), ("mit-1804", "18-04-complex-variables-with-applications-spring-2018", "NPE"),
    ("mit-1806", "18-06sc-linear-algebra-fall-2011", "NPE"), ("mit-18330", "18-330-introduction-to-numerical-analysis-spring-2012", "NP"),
    ("mit-6041", "6-041sc-probabilistic-systems-analysis-and-applied-probability-fall-2013", "NPE")]
W = "ELTR%s_sec1 ELTR%s_sec2 ELTR%s_sec3"
KUP = {   # file: (title, "output" worksheets or "model" modules, names)
    "kup-ws-dc-1": ("Worksheets with answers: DC circuits I", "output", W % (100, 100, 100)), "kup-ws-dc-2": ("Worksheets with answers: DC circuits II", "output", W % (105, 105, 105)),
    "kup-ws-ac-1": ("Worksheets with answers: AC circuits I", "output", W % (110, 110, 110)), "kup-ws-ac-2": ("Worksheets with answers: AC circuits II", "output", W % (115, 115, 115)),
    "kup-ws-semi-1": ("Worksheets with answers: Semiconductors I", "output", W % (120, 120, 120)), "kup-ws-semi-2": ("Worksheets with answers: Semiconductors II", "output", W % (125, 125, 125)),
    "kup-ws-opamp-1": ("Worksheets with answers: Operational amplifiers I", "output", "ELTR130_sec1 ELTR130_sec2"), "kup-ws-opamp-2": ("Worksheets with answers: Operational amplifiers II", "output", "ELTR135_sec1 ELTR135_sec2"),
    "kup-ws-digital-1": ("Worksheets with answers: Digital circuits I", "output", W % (140, 140, 140)), "kup-ws-digital-2": ("Worksheets with answers: Digital circuits II", "output", W % (145, 145, 145)),
    "kup-mod-dc": ("Modules: DC circuit laws and network theorems", "model", "mod_ohm mod_series mod_parallel mod_seriesparallel mod_kvl mod_kcl mod_loop_mesh mod_super mod_thevenin_norton mod_maxpower"),
    "kup-mod-ac": ("Modules: AC circuits, phasors and resonance", "model", "mod_ac mod_phasor mod_rxz mod_ac_s mod_ac_p mod_ac_sp mod_resonance mod_filters mod_powerfactor"),
    "kup-mod-3phase": ("Modules: Polyphase power and transformers", "model", "mod_polyphase mod_polyphase_transformer mod_transformer mod_symmetrical mod_pt_ct mod_powerfactor mod_phasor_diagram"),
    "kup-mod-protection": ("Modules: Power system protection and relays", "model", "mod_psprotect mod_prot_relay mod_50_51_relay mod_87T_relay mod_87GLB_relay mod_21_relay mod_67_relay mod_79_relay mod_86_relay"),
    "kup-mod-grid": ("Modules: Electric grid, breakers and overcurrent protection", "model", "mod_grid mod_breaker mod_overcurrent mod_overvoltage mod_acmeter mod_hazards"),
    "kup-mod-machines": ("Modules: Electric motors, generators and starters", "model", "mod_dcmotor mod_dcgen mod_acmotor mod_acgen mod_acstarter mod_vfd mod_em"),
    "kup-mod-converters": ("Modules: Power conversion (rectifiers, DC-DC, inverters, VFD)", "model", "mod_rectifier mod_dc2dc mod_dc2ac mod_pwm mod_vfd mod_linvreg mod_spice_power mod_thermal"),
    "kup-mod-switches": ("Modules: Power switches (thyristors, transistors, diodes)", "model", "mod_thyristor mod_thyristorswitch mod_qswitch mod_diodeswitch mod_spice_switching"),
    "kup-mod-semi": ("Modules: Diodes, transistors and amplifiers", "model", "mod_semi mod_pn mod_bjt mod_fet mod_qbias mod_bjtamp mod_fetamp mod_ampperf mod_multiamp mod_diffamp"),
    "kup-mod-opamp": ("Modules: Operational amplifiers, oscillators and feedback", "model", "mod_opamp mod_comparator mod_feedback mod_oscillator mod_analogcomp mod_555 mod_advfilters mod_spice_amp"),
    "kup-mod-logic": ("Modules: Combinational and sequential logic", "model", "mod_number mod_logicgates mod_boolean mod_comblogic mod_mux mod_latchlogic mod_counter mod_shiftreg mod_fsm mod_memory"),
    "kup-mod-micro": ("Modules: Microprocessors, microcontrollers and FPGA", "model", "mod_digicomp mod_mpu mod_mcu_430 mod_assembly mod_c mod_fpga mod_cis"),
    "kup-mod-plc": ("Modules: PLC programming", "model", "mod_plc mod_ladderlogic mod_plc_io mod_plc_discrete mod_plc_exec mod_plc_timer mod_plc_counter mod_plc_seq mod_plc_math mod_plc_analog mod_plc_reg mod_plc_comms"),
    "kup-mod-serial": ("Modules: Serial communication and Modbus", "model", "mod_serialcomm mod_232_422_485 mod_spi mod_modbus mod_encoder mod_codes"),
    "kup-mod-control": ("Modules: Sensors, data acquisition and PID control", "model", "mod_introinst mod_sensors mod_analoginst mod_analogdigital mod_daq mod_closedloop mod_pid"),
    "kup-mod-networks": ("Modules: Ethernet, TCP/IP and cybersecurity", "model", "mod_digital mod_ethernet mod_tcpip mod_cybersecurity mod_fiberoptic mod_iot"),
    "kup-mod-radio": ("Modules: Radio, modulation and receivers", "model", "mod_rfintro mod_radio mod_modulation mod_mixer mod_pll mod_rftransmit mod_rfreceive mod_rfmeasure mod_noise mod_freqdomain"),
    "kup-mod-antennas": ("Modules: Antennas, transmission lines and link budgets", "model", "mod_antenna mod_antennasystem mod_tline mod_smith mod_balun mod_linkbudget mod_rfamp")}
HK = "https://www.math.hkust.edu.hk/~machas/"
WEB = {"hkust-differential-equations": HK + "differential-equations.pdf", "hkust-numerical-methods": HK + "numerical-methods.pdf", "hkust-matrix-algebra": HK + "matrix-algebra-for-engineers.pdf",
       "hkust-vector-calculus": HK + "vector-calculus-for-engineers.pdf", "hkust-de-engineers": HK + "differential-equations-for-engineers.pdf", "hkust-numerical-engineers": HK + "numerical-methods-for-engineers.pdf",
       "hkust-applied-linear-algebra": HK + "applied-linear-algebra-and-differential-equations.pdf",
       "adams-signals-systems": "https://www.ece.uvic.ca/~frodo/sigsysbook/downloads/signals_and_systems-6.0.pdf",
       "py4e": "https://do1.dr-chuck.com/pythonlearn/EN_us/pythonlearn.pdf", "py4e-ar": "https://www.py4e.com/translations/AR/ar/book_ar_2023_01_01.pdf",
       "chew-em-theory": "https://engineering.purdue.edu/wcchew/ece604f20/EMFTAll.pdf",
       "trench-differential-equations": "https://digitalcommons.trinity.edu/cgi/viewcontent.cgi?article=1008&context=mono"}
