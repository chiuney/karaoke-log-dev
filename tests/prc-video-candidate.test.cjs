const test=require("node:test"),assert=require("node:assert/strict");
const {selectCandidate}=require("../lib/prc-video-candidate.cjs");
const item=(videoId,title,channelTitle)=>({id:{videoId},snippet:{title,channelTitle}});
test("matches song and artist",()=>assert.equal(selectCandidate("スパークル","RADWIMPS",[item("aaaaaaaaaaa","スパークル","別人"),item("bbbbbbbbbbb","スパークル RADWIMPS","RADWIMPS")]),"bbbbbbbbbbb"));
test("normalizes width and case",()=>assert.equal(selectCandidate("曲","ＲＡＤＷＩＭＰＳ",[item("aaaaaaaaaaa","曲","radwimps")]),"aaaaaaaaaaa"));
test("rejects missing match and invalid ID",()=>assert.equal(selectCandidate("曲","歌手",[item("bad","曲 歌手","歌手"),item("aaaaaaaaaaa","別曲","歌手")]),null));
test("stable ties",()=>assert.equal(selectCandidate("曲","歌手",[item("aaaaaaaaaaa","曲 歌手","歌手"),item("bbbbbbbbbbb","曲 歌手","歌手")]),"aaaaaaaaaaa"));
