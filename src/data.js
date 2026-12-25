export const categories = [
  { id: 'semiconductor', name: 'Semiconductors', color: '#53616b' },
  { id: 'capacitor', name: 'Capacitors', color: '#3778c5' },
  { id: 'magnetic', name: 'Magnetics', color: '#e58338' },
  { id: 'driver', name: 'Gate drivers', color: '#88c7aa' },
  { id: 'control', name: 'Control card', color: '#118e87' },
  { id: 'thermal', name: 'Thermal', color: '#959d9f' },
  { id: 'emi', name: 'EMI filter', color: '#e5bf4b' },
  { id: 'structure', name: 'Structure', color: '#b1b7b5' },
];
const part = (id, category, name, position, explode, description, role, material, type, extra = {}) => ({ id, category, name, position, explode, description, role, material, type, ...extra });
export const components = [
  part('T1','magnetic','High-frequency transformer',[-.15,.64,-.1],[0,3.1,0],'Isolates the 400 V and 48 V buses. The turns ratio sets the voltage ratio across the windings. Leakage inductance works with L1 to limit the rate of change of current.','Galvanic isolation','Ferrite + copper','transformer'),
  part('L1','magnetic','Transfer inductor',[-2.55,.65,-.15],[-2,2.4,-.3],'Limits how quickly current changes between the two bridges. Together with transformer leakage inductance, it determines how much power flows for a given phase shift.','AC-link energy storage','Ferrite + copper','inductor'),
  ...Array.from({length:8},(_,i)=>part(`Q${i+1}`,'semiconductor',`${i<4?'HV SiC':'LV silicon'} MOSFET ${i%4+1}`,[[-4.15,-3.05,-1.95,-.85,.85,1.95,3.05,4.15][i],.62,3.98],[(i-3.5)*.35,1.4+(i%2)*.5,2.3],i<4?'This silicon carbide MOSFET is one of four switches in the 400 V bridge. An insulating pad separates its metal tab from the heatsink.':'This silicon MOSFET is one of four switches in the 48 V bridge. Its timing relative to the 400 V bridge controls the direction and amount of power transfer.',i<4?'High-voltage bridge':'Low-voltage bridge',i<4?'Silicon carbide':'Silicon','mosfet',{side:i<4?'HV':'LV'})),
  ...Array.from({length:6},(_,i)=>part(`C${i+1}`,'capacitor',`${i<2?'HV DC-link':'LV DC-link'} capacitor ${i<2?i+1:i-1}`,i<2?[-3.45+i*1.32,.64,-1.95]:[2.5+((i-2)%2)*1.25,.64,-1.5+Math.floor((i-2)/2)*1.45],[(i<2?-1:1)*(1.1+(i%2)*.4),1.8+(i%2)*.65,i<2?-1.4:-.4], 'Supplies switching current and reduces DC bus ripple. Capacitance and equivalent series resistance (ESR) affect voltage ripple. Ripple current heats the capacitor through its ESR.','DC-bus energy buffer','Aluminum electrolytic','capacitor',{tall:i<2})),
  ...Array.from({length:4},(_,i)=>part(`GD${i+1}`,'driver',`Gate driver board ${i+1}`,[[-3.6,-1.4,1.4,3.6][i],.64,2.55],[(i<2?-1:1)*1.1,3.6,1.2],'Drives both MOSFETs in one bridge leg. Gate resistance and driver current affect switching speed, switching loss and voltage overshoot.','Two gate-drive channels','FR-4 + driver ICs','driver')),
  part('CTRL1','control','Digital control card',[-.25,.7,-2.85],[0,4.1,-1.6],'Uses voltage and current feedback to set the timing of the two bridges. It sends pulse-width modulation (PWM) signals to the gate drivers.','PWM + feedback control','FR-4 + digital controller','control'),
  part('HS1','thermal','Finned aluminum heatsink',[0,-.34,0],[0,-1.1,0],'Conducts heat from the switch tabs through insulating pads to the fins. Airflow and thermal resistance affect the junction temperature.','Heat spreading + cooling','Aluminum','heatsink'),
  part('EMI1','emi','EMI filter board',[-4.85,.59,-.4],[-3.1,.7,-.5],'Holds the common-mode choke and film capacitors near the input to reduce conducted electromagnetic interference (EMI).','Input noise suppression','FR-4','emiBoard'),
  part('LCM1','emi','Common-mode choke',[-4.85,.64,-.5],[-3.4,2.1,-.6],'The two windings share a ferrite core. Load currents produce opposing flux. Common-mode currents produce flux in the same direction, so the choke impedes them.','Common-mode attenuation','Ferrite + copper','choke'),
  part('CX1','emi','Input film capacitor A',[-4.85,.64,-1.75],[-3.4,1.5,-1.5],'Shunts high-frequency differential-mode current between the DC input conductors.','Differential-mode filtering','Metallized film','film'),
  part('CX2','emi','Input film capacitor B',[-4.85,.64,.85],[-3.4,1.6,1.1],'Works with CX1 to filter high-frequency noise across the input. The leads and PCB connections affect how well the capacitor works at high frequencies.','Differential-mode filtering','Metallized film','film'),
  part('PCB1','structure','Main power PCB',[0,.47,0],[0,.3,0],'Holds the components and connects the power and control circuits. The printed outlines identify mounting locations. Routing and insulation clearances are illustrative.','Interconnection + support','FR-4 + copper','mainboard'),
  part('BB1','structure','HV positive DC-link busbar',[-3.95,.63,-.2],[-1.6,1.55,.25],'Carries current from the positive DC bus to the high-voltage bridge. Placing the return conductor nearby helps reduce loop inductance.','HV+ DC-link interconnect','Copper','busbar',{polarity:'HV+'}),
  part('BB2','structure','HV negative DC-link busbar',[-3.45,.63,-.2],[-1.3,1.8,.25],'Provides the return path for BB1 on the 400 V side. The spacing between the two bars affects switching-loop inductance.','HV− DC-link return','Copper','busbar',{polarity:'HV−'}),
  part('J1','structure','High-voltage terminal',[-5.05,.64,2.35],[-2.5,1.3,2.1],'Connects the 400 V bus to the input filter and high-voltage bridge.','400 V DC port','Polymer + copper alloy','terminal'),
  part('J2','structure','Low-voltage terminal',[5.15,.64,2.05],[2.7,1.3,1.8],'Connects the 48 V bus to the low-voltage bridge. At the same power, this side carries more current than the 400 V side.','48 V DC port','Polymer + copper alloy','terminal'),
];
export const byId = Object.fromEntries(components.map(p=>[p.id,p]));
export const steps = [
 {name:'Filter & buffer',part:'LCM1',category:'emi',short:'Clean DC in',text:'The input EMI network attenuates conducted switching noise. DC-link capacitors provide a local energy buffer.'},
 {name:'Switch the HV bridge',part:'Q1',category:'semiconductor',short:'DC → high-frequency AC',text:'Four high-voltage SiC MOSFETs form an active full bridge, applying a high-frequency square wave to the magnetic link.'},
 {name:'Transfer & isolate',part:'T1',category:'magnetic',short:'Magnetic energy transfer',text:'The series inductance shapes link current, while the transformer changes the voltage ratio and provides galvanic isolation.'},
 {name:'Switch the LV bridge',part:'Q5',category:'semiconductor',short:'High-frequency AC → DC',text:'A second full bridge uses synchronous MOSFET switching. Phase shift between the bridges controls the direction and amount of transferred power.'},
 {name:'Buffer DC out',part:'C3',category:'capacitor',short:'48 V DC bus',text:'The low-voltage capacitor bank smooths bus ripple. Reverse the relative phase shift and the same architecture transfers energy the other way.'},
];
