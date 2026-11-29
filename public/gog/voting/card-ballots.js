export const vetoRule = 'Qualifying changes can only be vetoed by Judge Majority.';

export function qualificationProgress(supporters, total, openRule) {
  // Round down for display so a near miss can never appear to meet the cut.
  const percent = total ? Math.floor(1000 * supporters / total) / 10 : 0;
  let share = total ? percent + '% for' : 'No ballots yet';
  if (supporters > 0 && percent === 0) share = 'Under 0.1% for';
  const progress = qualificationStatus(supporters, total, openRule);
  return progress ? share + ' · ' + progress : share;
}

function qualificationStatus(supporters, total, openRule) {
  if (!openRule) return '';
  const {supportPercent, minSupporters} = openRule;
  // Each new supporter adds one to both sides of the fraction (supporters + n) / (total + n).
  const deficit = supportPercent * total - 100 * supporters;
  if (deficit > 0 && supportPercent === 100) return 'Needs unanimous support';
  const votesForShare = deficit > 0 ? Math.ceil(deficit / (100 - supportPercent)) : 0;
  const needed = Math.max(0, minSupporters - supporters, votesForShare);
  if (!needed) return 'Qualifies';
  return needed + ' more upvote' + (needed === 1 ? '' : 's') + ' to qualify';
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
  $('candidate-count').hidden=false;
  $('candidate-count').textContent=cards.size;
  const supporters = rule.minSupporters === 1 ? 'supporter' : 'supporters';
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
    const button=(choice,label)=>`<button type="button" data-choice="${choice}" aria-pressed="${selected===choice}" ${locked}><span>${selected===choice?icon('check'):''}${escape(label)}</span></button>`;
    const pick=ranks.get(c.card);
    const tone=pick?.status==='pick'?String(pick.rank):pick?.status==='cutoff-tie'?'tie':'';
    const standing=pick ? `<span class="card-standing"><strong class="${tone?'pick-badge':'lean'}">${escape(pick.label)}</strong>${!single ? ` <span class="pick-target">${escape(statuses[pick.target])}</span>` : ''}</span>` : '';
    const tallyChoice=(choice,count,label)=>{
      const yours=selected===choice;
      return `<span class="votes-${choice>0?'for':'against'}"${yours?` data-your-vote title="Your vote · ${escape(choiceName(card,mine))}"`:''}>${count} ${escape(label)}${yours?icon('check'):''}</span>`;
    };
    const splits=options.map(o=>tallyChoice(o.id,o.up,single?'for':statuses[o.target]));
    splits.push(tallyChoice(0,single?card.down:card.keep,single?'against':'against all'));
    if(!single)for(const o of options) if(o.down)splits.push(tallyChoice(-o.id,o.down,'against '+statuses[o.target]));
    const openRule=open&&!board.reviewDiscarded?rule:null;
    const progress=single?'':options.map(o=>
      `<span class="qualification">${escape(statuses[o.target])} · ${escape(qualificationProgress(o.up,card.votes,openRule))}</span>`
    ).join('');
    // Each member has one ballot on the whole card, even when several limits compete.
    const ballotOption=options.find(o=>o.id===Math.abs(mine)) || options[0];
    const detail=options.map(o=>{
      const author=open && o.starter===board.username;
      const remove=open && mine!==undefined && o===ballotOption;
      const status=single?qualificationStatus(o.up,card.votes,openRule):'';
      const disclosureGroup='proposal-tools-'+o.id;
      return `<section class="ballot-option" data-option="${o.id}" ${o.id===c.id?'':`id="candidate-${o.id}"`}>
      <div class="proposal-reason"><strong>${escape(o.starter)}${single?'':' · '+escape(statuses[o.target])}</strong><p>${escape(o.reason)}</p></div>
      ${o.ruling?`<p class="ruling"><b>Ruling</b> ${escape(o.ruling)}</p>`:''}
      <div class="ballot-line"><div class="ballot-choices">${button(o.id,single?'For':'For '+statuses[o.target])}${single?button(0,'Against'):''}</div>${status?`<span class="progress-note">${escape(status)}</span>`:''}</div>
      <div class="ballot-tools"><details class="comments" name="${disclosureGroup}" data-option="${o.id}"><summary><svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M3 4h18v12H9l-6 5z"/></svg><span data-comment-count>Comments (${o.comments})</span></summary><div class="thread"></div></details>
      ${author||remove?`<details class="proposal-more" name="${disclosureGroup}" data-option="${o.id}"><summary>More <span aria-hidden="true">···</span></summary>
        <div class="more-actions">${remove?'<button type="button" data-choice="remove">Withdraw my vote</button>':''}
        ${author?`<button type="button" data-edit-reason="${o.id}">Edit proposal text</button>`:''}
        ${author&&!o.committed?`<button type="button" data-withdraw="${o.id}">Withdraw proposal</button>`:''}</div></details>`:''}</div></section>`;
    }).join('');
    return `<article class="candidate" id="candidate-${c.id}" data-id="${c.id}" data-card="${c.card}"${mine!==undefined?' data-voted':''}${tone?` data-pick="${tone}"`:''}>
      <button class="candidate-art" type="button" data-view-card aria-label="View card details for ${escape(c.name)}">${cardArt(c.card)}</button>
      <details class="proposal"><summary class="proposal-summary"><span class="summary-card">${standing}<strong class="candidate-title">${escape(c.name)}</strong>
      <span class="limits"><span class="sr">Current limit </span>${limitBadge(c.published)}${icon('arrow-right')}<span class="sr">Proposed limits </span>${options.map(o=>limitBadge(o.target)).join(' ')}</span></span>
      <span class="vote-result"><span class="tally">${single ? `<strong class="share">${escape(qualificationProgress(c.up,card.votes,null))}</strong>` : progress}<span class="split">${splits.join(' · ')}</span></span>
      ${mine!==undefined?`<span class="row-note">Your vote · ${escape(choiceName(card,mine))}</span>`:''}</span>
      <span class="disclose" aria-hidden="true">${icon('chevron-right')}</span></summary>
      <div class="proposal-body ballot-detail">${detail}${single?'':`<div class="ballot-choices against-all">${button(0,'Against all changes')}</div>`}</div></details></article>`;
  }
  const list=$('candidates');
  const opened=[...list.querySelectorAll('.proposal[open]')].map(el=>el.closest('article').id);
  const threads=[...list.querySelectorAll('.comments[open]')].map(el=>[el.dataset.option,el.querySelector('textarea')?.value||'']);
  const openActions=[...list.querySelectorAll('.proposal-more[open]')].map(el=>el.dataset.option);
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
  for(const id of openActions){const more=list.querySelector(`.proposal-more[data-option="${Number(id)}"]`);if(more)more.open=true;}
  if(focusRow){
    const selector=focus.hasAttribute('data-choice')?`[data-choice="${focus.dataset.choice}"]`:'.proposal-summary';
    ($(focusRow)?.querySelector(selector)||$(focusRow)?.querySelector('.proposal-summary'))?.focus({preventScroll:true});
  }
}
