const team=(name,wins,other=0)=>({name,wins,other})
export const examples={
  east:{teams:[team('New York',75,7),team('Baltimore',71,12),team('Boston',69,17),team('Toronto',63,13),team('Detroit',49,20)],
    games:[[0,1,3],[0,2,8],[0,3,7],[0,4,3],[1,2,2],[1,3,7],[1,4,4]],target:4,places:1,ties:'favor'},
  four:{teams:[team('Atlanta',83),team('Philadelphia',80),team('New York',78),team('Montreal',77)],
    games:[[0,1,1],[0,2,6],[0,3,1],[1,3,2]],target:1,places:1,ties:'favor'},
  cup:{teams:[team('Sharks',12),team('Royals',12),team('Foxes',11),team('Waves',11),team('Owls',10),team('Jets',9)],
    games:[[0,1,3],[0,2,1],[0,3,1],[1,2,1],[1,3,1],[2,4,2],[2,5,1],[3,4,1],[3,5,2],[4,5,2]],target:3,places:2,ties:'favor'},
  final:{teams:[team('East',8),team('North',8),team('West',6)],games:[],target:0,places:1,ties:'against'}
}
