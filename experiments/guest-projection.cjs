const {compute}=require('./server-analysis.cjs');
const {guestProjection}=require('../guest-projection.js');
module.exports={guestProjection,computeGuest:input=>guestProjection(compute(input))};
