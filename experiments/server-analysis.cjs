const analysis=require('../analysis.js');
const core=require('../dashboard-core.js');
module.exports.compute=input=>core.computeRecords(core.adaptRecords(input),analysis);
