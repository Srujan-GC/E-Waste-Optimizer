export type Ward = {id:number;name:string;corporation:string;area:string;bins:number;fill:number;centres:number};
export const wards:Ward[]=[
{id:1,name:"Shivajinagar",corporation:"Bengaluru Central",area:"Central Bengaluru",bins:12,fill:62,centres:3},
{id:2,name:"Vasanth Nagar",corporation:"Bengaluru Central",area:"Central Bengaluru",bins:9,fill:38,centres:2},
{id:3,name:"Jayanagar",corporation:"Bengaluru South",area:"South Bengaluru",bins:15,fill:74,centres:4},
{id:4,name:"Basavanagudi",corporation:"Bengaluru South",area:"South Bengaluru",bins:11,fill:51,centres:2},
{id:5,name:"Koramangala",corporation:"Bengaluru South",area:"South Bengaluru",bins:14,fill:83,centres:3},
{id:6,name:"BTM Layout",corporation:"Bengaluru South",area:"South Bengaluru",bins:10,fill:29,centres:2},
{id:7,name:"Indiranagar",corporation:"Bengaluru East",area:"East Bengaluru",bins:13,fill:67,centres:3},
{id:8,name:"Marathahalli",corporation:"Bengaluru East",area:"East Bengaluru",bins:8,fill:91,centres:2},
{id:9,name:"Whitefield",corporation:"Bengaluru East",area:"East Bengaluru",bins:16,fill:45,centres:4},
{id:10,name:"Malleshwaram",corporation:"Bengaluru West",area:"West Bengaluru",bins:12,fill:57,centres:3},
{id:11,name:"Rajajinagar",corporation:"Bengaluru West",area:"West Bengaluru",bins:10,fill:33,centres:2},
{id:12,name:"Yelahanka",corporation:"Bengaluru North",area:"North Bengaluru",bins:9,fill:71,centres:2}
];
export type Centre={id:number;name:string;address:string;lat:number;lng:number;type:string;verified:boolean};
export const centres:Centre[]=[
{id:1,name:"KSPCB-authorized recycler – example listing",address:"Peenya Industrial Area, Bengaluru",lat:13.0285,lng:77.5197,type:"Authorized recycler",verified:false},
{id:2,name:"E-waste collection point – demo",address:"Indiranagar, Bengaluru",lat:12.9784,lng:77.6408,type:"Collection point",verified:false},
{id:3,name:"E-waste collection point – demo",address:"Jayanagar, Bengaluru",lat:12.9250,lng:77.5838,type:"Collection point",verified:false},
{id:4,name:"E-waste collection point – demo",address:"Whitefield, Bengaluru",lat:12.9698,lng:77.7500,type:"Collection point",verified:false},
{id:5,name:"E-waste collection point – demo",address:"Koramangala, Bengaluru",lat:12.9352,lng:77.6245,type:"Collection point",verified:false}
];
export const stats={wards:369,bins:139,centres:31,recycled:2840};
