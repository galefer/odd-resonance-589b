export const vetoRule = 'Qualifying changes can only be vetoed by Judge Majority.';

export function qualificationProgress(supporters, total, openRule) {
  // Round down for display so a near miss can never appear to meet the cut.
  const percent = total ? Math.floor(1000 * supporters / total) / 10 : 0;
  let share = total ? percent + '% for' : 'No ballots yet';
  if (supporters > 0 && percent === 0) share = 'Under 0.1% for';
  if (!openRule) return share;

  const {supportPercent, minSupporters} = openRule;
  // Each new supporter adds one to both sides of the fraction (supporters + n) / (total + n).
  const deficit = supportPercent * total - 100 * supporters;
  if (deficit > 0 && supportPercent === 100) return share + ' · Needs unanimous support';
  const votesForShare = deficit > 0 ? Math.ceil(deficit / (100 - supportPercent)) : 0;
  const needed = Math.max(0, minSupporters - supporters, votesForShare);
  if (!needed) return share + ' · Qualifies';
  return share + ' · ' + needed + ' more upvote' + (needed === 1 ? '' : 's') + ' to qualify';
}

export function compareVoteTotals(a,b,sort){
  let difference;
  if(sort==='least')difference=(a.up+a.down)-(b.up+b.down);
  else if(sort==='down')difference=b.down-a.down;
  else difference=b.up-a.up || a.down-b.down;
  return difference || a.name.localeCompare(b.name,'en') || a.id-b.id;
}

export function renderCardBallots(board,ui){
  const {$,escape,statuses,limitBadge,cardArt,icon,open}=ui;
  const cards=new Map();
  for(const c of [...board.candidates].sort((a,b)=>a.id-b.id)){
    if(!cards.has(c.card))cards.set(c.card,{card:c.card,id:c.id,name:c.name,first:c,options:[],votes:0,up:0,down:0,keep:0});
    cards.get(c.card).options.push(c);
  }
  for(const v of board.counts){
    const card=cards.get(v.card);
    if(!card)continue;
    card.votes+=v.votes;
    if(v.choice>0)card.up+=v.votes;
    else card.down+=v.votes;
    if(v.choice===0)card.keep=v.votes;
  }
  const shortlist=board.shortlist;
  const ranks=new Map((shortlist?.entries||[]).map(p=>[p.card,p]));
  const sort=$('sort');
  const rule=board.reviewRule;
  const total=board.counts.reduce((n,v)=>n+v.votes,0);
  $('candidate-count').hidden=false;
  $('candidate-count').textContent=cards.size;
  const supporters = rule.minSupporters === 1 ? 'supporter' : 'supporters';
  $('board-leaning').textContent = `${total} ${total === 1 ? 'vote' : 'votes'} · ${rule.supportPercent}% per card + ${rule.minSupporters} ${supporters} to qualify`;
  const picks = [], others = [];
  for (const card of cards.values()) {
    const entry = ranks.get(card.card);
    if (entry?.status === 'pick' || entry?.status === 'cutoff-tie') picks.push(card);
    else others.push(card);
  }
  picks.sort((a,b) => ranks.get(a.card).rank - ranks.get(b.card).rank || a.name.localeCompare(b.name,'en'));
  others.sort((a,b) => compareVoteTotals(a,b,sort.value));
  sort.parentElement.hidden = others.length < 2;
  $('remaining-count').textContent = others.length;
  if (shortlist) {
    const tie = shortlist.entries.find(entry => entry.status === 'cutoff-tie');
    const filled = shortlist.entries.filter(entry => entry.status === 'pick').length;
    const places = shortlist.limit === 1 ? 'place' : 'places';
    const result = tie ? `${tie.places} ${tie.places === 1 ? 'place' : 'places'} tied` : `${filled} of ${shortlist.limit} ${places}`;
    $('pick-places').textContent = open ? result : 'At close · ' + result;
  }
  $('review-rules').hidden=false;
  const explanation = $('review-rules').querySelector('p');
  explanation.textContent = `A proposed limit qualifies with at least ${rule.supportPercent}% of all votes on its card and at least ${rule.minSupporters} ${supporters} for that exact limit. Votes against the change and votes for other limits count in the card total.`;
  if (shortlist) {
    explanation.append(document.createElement('br'), document.createElement('br'),
      'The number of review places is 30% of distinct proposed cards, rounded up and capped at three. Qualifying limits rank by supporters, then by share of votes on their card. Kirk settles ties for the last place.');
    if (shortlist.priorityOnly) explanation.append(' In this period the picks set review priority. Every qualifying limit goes to review.');
  }
  explanation.append(document.createElement('br'), document.createElement('br'),
    `You can vote once per card and propose up to ${board.nominationLimit} distinct cards. The upvotes needed assume each new vote supports that limit. ${vetoRule} Kirk publishes the official banlist manually.`);
  const myBallots=new Map(board.mine.map(b=>[b.card,b.choice]));
  function choiceName(card,choice){
    if(choice===0)return card.options.length===1?'Against':'Against all changes';
    const option=card.options.find(c=>c.id===Math.abs(choice));
    if(choice<0 && card.options.length===1)return 'Against';
    return (choice<0?'Against ':'For ')+(statuses[option?.target]||'earlier option');
  }
  function cardLink(card, label, tone='') {
    return `<a class="activity-link" href="#candidate-${card.first.id}"><strong>${escape(card.name)}</strong><span class="${tone}">${escape(label)}</span>${icon('chevron-right')}</a>`;
  }
  const activityFocus = $('activity').contains(document.activeElement) ? document.activeElement.closest('a') : null;
  const voteCount = board.mine.length, proposalCount = board.nominations.length;
  $('vote-count').textContent = voteCount;
  $('nomination-count').textContent = proposalCount;
  $('activity-counts').textContent = `${voteCount} ${voteCount===1?'vote':'votes'} · ${proposalCount} ${proposalCount===1?'proposal':'proposals'}`;
  $('allowance').textContent = `${proposalCount} of ${board.nominationLimit} proposals used`;
  $('activity-votes').innerHTML = board.mine.map(v => {
    const card=cards.get(v.card);
    if (!card) return '';
    const label = v.choice===0 && card.options.length===1 ? 'Against · Keep '+statuses[card.first.published] : choiceName(card,v.choice);
    return cardLink(card,label,v.choice>0?'votes-for':'votes-against');
  }).join('') || '<p>You haven’t voted on any proposals this period.</p>';
  $('nomination-list').innerHTML = board.nominations.map(n => {
    const card=cards.get(n.card), own=card?.options.find(o=>o.starter===board.username);
    return own ? cardLink(card,'Proposed · '+statuses[own.target]) : `<p>${escape(n.name||('Card '+n.card))} · withdrawn</p>`;
  }).join('') || '<p>You haven’t proposed a change this period.</p>';
  if (activityFocus) {
    const panel = $('activity-proposals').hidden ? $('activity-votes') : $('nomination-list');
    panel.querySelector(`a[href="${activityFocus.hash}"]`)?.focus({preventScroll:true});
  }
  function row(card){
    const c=card.first, options=card.options.sort((a,b)=>Object.values(statuses).indexOf(statuses[a.target])-Object.values(statuses).indexOf(statuses[b.target]));
    const mine=myBallots.get(card.card), locked=open?'':'disabled';
    const single=options.length===1;
    // An earlier downvote on the sole target has the same visible position as a vote against changing the card.
    const selected=single && mine===-c.id?0:mine;
    const button=(choice,label,count)=>`<button type="button" data-choice="${choice}" class="${choice===0?'keep-choice':'change-choice'}" aria-pressed="${selected===choice}" ${locked}>${escape(label)} · ${count}${selected===choice?' · Yours':''}</button>`;
    const pick=ranks.get(c.card);
    const tone=pick?.status==='pick'?String(pick.rank):pick?.status==='cutoff-tie'?'tie':'';
    const standing=pick ? `<span class="card-standing"><strong class="${tone?'pick-badge':'lean'}">${escape(pick.label)}</strong>${!single ? ` <span class="pick-target">${escape(statuses[pick.target])}</span>` : ''}</span>` : '';
    const splits=options.map(o=>`<span class="votes-for">${o.up} ${options.length===1?'for':escape(statuses[o.target])}</span>`);
    splits.push(`<span class="votes-against">${single?card.down:card.keep} ${single?'against':'against all'}</span>`);
    if(!single)for (const o of options) if(o.down)splits.push(`<span class="votes-against">${o.down} against ${escape(statuses[o.target])}</span>`);
    const progress=options.map(o=>{
      const label=single?'':escape(statuses[o.target])+' · ';
      const description=qualificationProgress(o.up,card.votes,open&&!board.reviewDiscarded?rule:null);
      return `<span class="qualification">${label}${escape(description)}</span>`;
    }).join('');
    const detail=options.map(o=>`<section data-option="${o.id}" ${o.id===c.id?'':`id="candidate-${o.id}"`}>
      <div class="case"><strong>${escape(o.starter)} · ${escape(statuses[o.target])}</strong><p>${escape(o.reason)}</p></div>
      ${o.ruling?`<p class="ruling"><b>Ruling</b> ${escape(o.ruling)}</p>`:''}
      ${open && o.starter===board.username?`<button type="button" data-edit-reason="${o.id}">Edit proposal text</button>`:''}
      ${open && o.starter===board.username&&!o.committed?`<button data-withdraw="${o.id}">Withdraw proposal</button>`:''}
      <details class="comments" data-option="${o.id}"><summary>Comments (${o.comments})</summary><div class="thread"></div></details></section>`).join('');
    return `<article class="candidate" id="candidate-${c.id}" data-id="${c.id}" data-card="${c.card}"${mine!==undefined?' data-voted':''}${tone?` data-pick="${tone}"`:''}>
      <button class="candidate-art" type="button" data-view-card aria-label="View card details for ${escape(c.name)}">${cardArt(c.card)}</button>
      <details class="proposal"><summary class="proposal-summary"><span class="summary-card">${standing}<strong class="candidate-title">${escape(c.name)}</strong>
      <span class="limits"><span class="sr">Current limit </span>${limitBadge(c.published)}${icon('arrow-right')}<span class="sr">Proposed limits </span>${options.map(o=>limitBadge(o.target)).join(' ')}</span></span>
      <span class="tally">${single ? `<strong class="share">${escape(qualificationProgress(c.up,card.votes,null))}</strong>` : progress}<span class="split">${splits.join(' · ')}</span></span><span class="disclose" aria-hidden="true">${icon('chevron-right')}</span>
      ${mine!==undefined?`<span class="row-note">Your vote · ${escape(choiceName(card,mine))}</span>`:''}</summary>
      <div class="proposal-body">${single?progress:''}<div class="votes">${options.map(o=>button(o.id,single?'For':'For '+statuses[o.target],o.up)).join('')}${button(0,single?'Against':'Against all changes',single?card.down:card.keep)}
      ${open&&mine!==undefined?'<button data-choice="remove">Withdraw my vote</button>':''}</div>${detail}</div></details></article>`;
  }
  const list=$('candidates');
  const opened=[...list.querySelectorAll('.proposal[open]')].map(el=>el.closest('article').id);
  const threads=[...list.querySelectorAll('.comments[open]')].map(el=>[el.dataset.option,el.querySelector('textarea')?.value||'']);
  const focus=document.activeElement, focusRow=focus?.closest('article')?.id;
  if (shortlist) {
    $('top-rows').innerHTML = picks.map(row).join('') ||
      '<p class="section-empty">'+(open?'No proposals currently qualify.':'No proposals qualified at close.')+'</p>';
  }
  $('remaining-rows').innerHTML = others.map(row).join('') || (cards.size ?
    '<p class="section-empty">All proposals are in Top Proposals.</p>' :
    `<div class="empty"><p>${open?'Start the first proposal in the card catalogue.':'No proposals this period.'}</p></div>`);
  for(const id of opened){const item=$(id);if(item)item.querySelector('.proposal').open=true;}
  for(const [id,draft] of threads){const thread=list.querySelector(`.comments[data-option="${Number(id)}"]`);if(thread){thread.dataset.draft=draft;thread.open=true;}}
  if(focusRow){
    const selector=focus.hasAttribute('data-choice')?`[data-choice="${focus.dataset.choice}"]`:'.proposal-summary';
    ($(focusRow)?.querySelector(selector)||$(focusRow)?.querySelector('.proposal-summary'))?.focus({preventScroll:true});
  }
}
