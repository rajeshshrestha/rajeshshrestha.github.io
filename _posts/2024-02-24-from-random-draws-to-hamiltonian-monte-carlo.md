---
layout: post
work_icon: sampling
experiments: true
title: "From Random Draws to Hamiltonian Monte Carlo"
date: 2024-02-24 09:00:00-0800
author: Rajesh Shrestha
description: "Why did a random walk that accepted more than four out of five proposals explore so little of a two-dimensional Gaussian?"
tags: probability sampling monte-carlo
categories: research
related_posts: false
_styles: |
  @import url("/assets/css/sampling-labs.css");
  #markdown-content mjx-container[display="true"] { overflow-x: auto; overflow-y: hidden; padding: .35rem 0; }
  .sampling-figure { margin: 2rem 0; }
  .sampling-figure img { display: block; width: 100%; height: auto; background: #fff; border-radius: 6px; }
  .sampling-figure figcaption { margin-top: .65rem; font-size: .9rem; line-height: 1.55; color: var(--global-text-color-light); }
  .sampling-comparison { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.25rem; margin: 2rem 0; }
  .sampling-comparison .sampling-figure { margin: 0; }
  @media (max-width: 640px) { .sampling-comparison { grid-template-columns: 1fr; } }
---

In one of my probability theory experiments, a random walk accepted **820 of its 999 proposals**. Yet the path covered only a short stretch of the distribution.

The target was a two-dimensional Gaussian. Its two coordinates had a correlation of $$0.995$$, so most of the probability lay along a thin diagonal ridge. Here is what happened when I tried two different ways of moving along it.

<div class="sampling-comparison">
  <figure class="sampling-figure">
    <a href="/assets/img/sampling-methods/random-walk-correlated.png">
      <img src="/assets/img/sampling-methods/random-walk-correlated.png" width="2928" height="2832" loading="lazy" alt="Small-radius random-walk proposals clustered within a short section of a narrow diagonal Gaussian contour.">
    </a>
    <figcaption><strong>Random-walk Metropolis, radius 0.3.</strong> Most moves stay near the center of the diagonal ridge.</figcaption>
  </figure>
  <figure class="sampling-figure">
    <a href="/assets/img/sampling-methods/hmc-correlated.png">
      <img src="/assets/img/sampling-methods/hmc-correlated.png" width="2936" height="2848" loading="lazy" alt="Hamiltonian Monte Carlo proposals spanning a much larger range along the same narrow diagonal Gaussian contour.">
    </a>
    <figcaption><strong>Hamiltonian Monte Carlo.</strong> The path covers a much longer stretch of the same ridge.</figcaption>
  </figure>
</div>

Both paths come from my project, _Overview and Analysis of Sampling Methods_. Each Hamiltonian Monte Carlo (HMC) proposal took 100 numerical integration steps, so the plots alone can't tell us which method produced more information per second. They do raise a useful question. **What does a sampler need to know about a distribution to move through it efficiently?**

<div id="sampling-experiments"></div>
<script type="module" src="/assets/js/sampling-labs.js"></script>

## What we want from a sample

Suppose I want the average value of some function $$g$$ under a probability density $$\pi$$. In a Bayesian model, for example, $$g$$ might predict a signal from a set of unknown parameters, and $$\pi$$ might be the posterior over those parameters. The quantity I want is

$$
\mu = \mathbb E_{\pi}[g(X)] = \int g(x)\pi(x)\,dx.
$$

With independent draws $$X_1,\ldots,X_N$$ from $$\pi$$, I can estimate that integral by averaging $$g(X_i)$$. If the variance is finite, the standard error falls as $$1/\sqrt N$$. Cutting the error in half takes four times as many independent draws.

There is a catch. I may know how to evaluate a function proportional to the density without knowing the constant that makes it integrate to one. I'll write that distinction as

$$
\pi(x)=\frac{\widetilde{\pi}(x)}{Z},
\qquad Z=\int\widetilde{\pi}(x)\,dx.
$$

The methods I tried differ in what they need to know about $$\pi$$ and how they deal with that unknown $$Z$$.

## Starting with a uniform draw

Imagine simulating a coin that lands heads 70% of the time. Draw a uniform number between zero and one. Call it heads if it falls in the first 70% of the interval. The same idea works for any discrete distribution. Give each outcome a slice of the interval equal to its probability.

**Inverse-transform sampling** generalizes this construction. Given the cumulative distribution function (CDF) $$F$$, draw $$U\sim\operatorname{Uniform}(0,1)$$ and set

$$
X=F^{-1}(U),\qquad
F^{-1}(u)=\inf\{x:F(x)\geq u\}.
$$

The chance that $$X$$ falls at or below $$x$$ is exactly the chance that $$U$$ falls at or below $$F(x)$$, which is $$F(x)$$. The definition using the infimum also handles jumps in a discrete CDF.

I tested this idea on Bernoulli, binomial, normal, gamma, and chi-square distributions. For a more complicated density, computing and inverting the CDF can be as difficult as the integral I originally wanted to estimate.

For an exponential distribution with rate $$\lambda$$, the inverse is $$x=-\log(1-u)/\lambda$$. Follow a single uniform draw through the curve below. The histogram shows what happens when we repeat the process.

<div id="lab-inverse"></div>

## When to discard a draw

**Rejection sampling** starts with a distribution $$q$$ that's easy to sample. The trick is to find a finite multiplier $$M$$ that makes the scaled proposal cover the target everywhere. In symbols, we need

$$
\widetilde{\pi}(x)\leq Mq(x).
$$

<figure class="sampling-figure">
  <a href="/assets/img/sampling-methods/rejection-envelope.png">
    <img src="/assets/img/sampling-methods/rejection-envelope.png" width="2888" height="1930" loading="lazy" alt="A broad scaled Gaussian proposal covering a target with two separated peaks. The unscaled proposal lies close to the horizontal axis.">
  </a>
  <figcaption>The green curve is a scaled Gaussian proposal. It needs to cover both peaks of the target in black. The bound must also hold in the tails, beyond the edges of the plot.</figcaption>
</figure>

Draw $$Y\sim q$$ and accept it with probability $$\widetilde{\pi}(Y)/(Mq(Y))$$. The density of proposals that survive this test is proportional to

$$
q(y)\frac{\widetilde{\pi}(y)}{Mq(y)}
=\frac{\widetilde{\pi}(y)}{M}.
$$

The accepted draws follow the target after normalization. Independent trials give independent accepted draws. Integrating the right-hand side gives the overall acceptance probability $$Z/M$$.

Look at the gap between the curves in the middle of the plot. The proposal puts a lot of probability right where the target has very little. Most draws in that gap get discarded. Could we keep them and adjust how much they count?

For the next two experiments, I use a smaller example with the same two-peak shape. The target is an equal mixture of two normal distributions centered at $$-2$$ and $$2$$, each with standard deviation $$0.7$$. The proposal is a single Gaussian. You can adjust its width in both experiments.

<div id="lab-rejection"></div>

## When to weight a draw

For an expectation, **importance sampling** does exactly that. If the normalized density is available, draw $$Y_i$$ independently from $$q$$ and use

$$
\widehat\mu_{\mathrm{IS}}
=\frac{1}{N}\sum_{i=1}^{N}g(Y_i)\frac{\pi(Y_i)}{q(Y_i)}.
$$

Each weight compensates for how often the proposal visits that point relative to the target. The estimator is unbiased provided the expectation exists and the proposal covers every region that contributes to it. Its variance can still be enormous if the proposal rarely visits a region that matters.

When $$Z$$ is unknown, dividing by the sum of the weights makes the constant cancel. The estimate becomes

$$
w_i=\frac{\widetilde{\pi}(Y_i)}{q(Y_i)},\qquad
\widehat\mu_{\mathrm{SNIS}}=
\frac{\sum_i w_i g(Y_i)}{\sum_i w_i}.
$$

This self-normalized estimator generally has some bias at finite sample sizes. With adequate support and integrability it converges to the right answer. In the two-peak example, I'd want to check how many draws carry most of the weight. If only a few draws account for nearly the entire estimate, another run can give a very different answer.

Here the quantity we want is the mean, which is exactly zero by symmetry. The effective sample size of the weights, $$(\sum_i w_i)^2/\sum_i w_i^2$$, tells us how concentrated the weights are. It cannot flag a peak the proposal missed entirely.

<div id="lab-importance"></div>

## Why the random walk stayed near the middle

The methods above use a fixed distribution to generate independent proposals. Markov chain Monte Carlo (MCMC) lets each draw depend on the last one. The aim is to construct a chain whose distribution approaches $$\pi$$ as it runs.

For my random walk, I proposed a point $$Y$$ uniformly inside a disk centered on the current point $$X$$. Since the proposal is symmetric, the Metropolis acceptance probability simplifies to

$$
\alpha(X,Y)=\min\left\{1,
\frac{\widetilde{\pi}(Y)}{\widetilde{\pi}(X)}\right\}.
$$

The normalizing constant cancels. If I reject a proposal, I record the current state again. Those repetitions count toward the average. Dropping them would generally change the distribution represented by the chain.

I first tried a circular Gaussian with identity covariance, then switched to the Gaussian in the opening plots. Its covariance matrix was

$$
\Sigma=
\begin{bmatrix}
20 & 19.9\\
19.9 & 20
\end{bmatrix}.
$$

The distribution is symmetric about the origin. What makes it difficult is the difference in scale along its two diagonals. The variances along those directions are $$39.9$$ and $$0.1$$. In units of standard deviation, the ridge is **about 20 times longer than it is wide**.

With a disk of radius $$0.3$$, the chain accepted about 82% of proposals. Most of those moves were tiny compared with the length of the ridge. Increasing the radius to $$0.7$$ helped the chain travel farther, but the rejection rate rose from about 18% to 34%. A bigger disk also proposes more moves across the narrow direction, where the density drops quickly.

I counted proposals using the [original notebook](https://github.com/rajeshshrestha/SamplingMethods/blob/698ebc7dc3ef95b9ffb0d5193bc3184663f0807f/Simulate.ipynb). Each run includes the initial state and 999 proposals. A rejected move adds an extra point to the drawing when the path returns to the previous state. Counting only the proposals gives 179 rejections at radius $$0.3$$ and 341 at radius $$0.7$$.

In the next three experiments, each chain starts at the origin. The lower trace tracks the position along the diagonal, $$(X_1+X_2)/\sqrt{2}$$. Its variance under the target is $$20(1+\rho)$$. The running estimate includes every state after the start, even when the chain stays put.

<div id="lab-metropolis"></div>

## Gibbs sampling makes the slowdown measurable

What if I could draw each coordinate exactly, given the other one? That's **Gibbs sampling**. For this Gaussian the first conditional distribution is

$$
X_1\mid X_2=x_2
\sim\mathcal N(0.995x_2,\,0.1995),
$$

where the second parameter is the variance. The other conditional has the same form with the indices swapped. Each update has very little room to move compared with the marginal variance of 20.

There's a quick way to quantify the effect. Write $$\rho=0.995$$ and let one sweep update $$X_1$$ and then $$X_2$$. The first update has conditional mean $$\rho X_{2,t}$$. The second multiplies that mean by $$\rho$$ again, so

$$
\mathbb E[X_{2,t+1}\mid X_{2,t}]=\rho^2X_{2,t}.
$$

At stationarity, successive values of the second coordinate have correlation $$\rho^2=0.990025$$. Even **100 full sweeps later**, the correlation is still $$\rho^{200}\approx 0.37$$. Every conditional draw was exact, yet the chain retains a long memory of where it started.

In the plot, one step completes both conditional updates. Switch to the diagonal axes to see what happens when the updates line up with the ridge.

<div id="lab-gibbs"></div>

## How Hamiltonian Monte Carlo travels farther

Imagine pushing a puck along a narrow valley. Its momentum carries it forward. As it moves up either wall, the slope steers it back toward the valley floor. HMC uses the gradient of the log density to steer a proposal in a similar way.

The position is $$x$$, and each trajectory begins with a fresh momentum $$r\sim\mathcal N(0,M)$$. Here $$M$$ is a positive-definite mass matrix. The Hamiltonian is the sum of potential and kinetic energy.

$$
\begin{aligned}
U(x)&=-\log\widetilde{\pi}(x),\\
K(r)&=\tfrac{1}{2}r^\top M^{-1}r,\\
H(x,r)&=U(x)+K(r).
\end{aligned}
$$

The joint density is proportional to $$\exp[-H(x,r)]$$. Integrating out momentum leaves the position distributed according to $$\pi$$. Hamilton's equations describe how position and momentum evolve together.

$$
\frac{dx}{dt}=M^{-1}r,\qquad
\frac{dr}{dt}=-\nabla U(x).
$$

I used the leapfrog integrator. A step of size $$\epsilon$$ updates momentum for half a step, position for a full step, and momentum for the remaining half.

$$
\begin{aligned}
r_{1/2}&=r-\tfrac{\epsilon}{2}\nabla U(x),\\
x'&=x+\epsilon M^{-1}r_{1/2},\\
r'&=r_{1/2}-\tfrac{\epsilon}{2}\nabla U(x').
\end{aligned}
$$

Exact dynamics conserve energy. Numerical integration introduces some error, so HMC uses a Metropolis correction at the end of the trajectory. With the final momentum reversed, the proposed state $$(x',r')$$ is accepted with probability

$$
\min\{1,\exp[H(x,r)-H(x',r')]\}.
$$

I used 100 leapfrog steps per proposal, with a step size of $$0.1$$ for a circular Gaussian with covariance $$2I$$ and $$0.05$$ for the correlated one. That's how the second path in the opening comparison was generated. The step size controls the integration error, and the trajectory length affects how far a proposal can travel. [Stan's HMC documentation](https://mc-stan.org/docs/reference-manual/mcmc.html) explains the tuning tradeoffs in detail.

In this experiment the mass matrix is the identity. One step draws a new momentum, follows the orange trajectory, and tests its endpoint. The intermediate leapfrog positions help generate the proposal. Only the state after the acceptance test enters the trace.

<div id="lab-hmc"></div>

## What I would measure next

The paths show where each chain traveled. To compare efficiency, I'd run several chains from dispersed starting points and measure how accurately each one estimates the same quantity in a fixed amount of time.

For this example I'd estimate the variance along the long diagonal. A chain stuck near the origin can get the mean almost exactly right by accident. It would have a much harder time recovering the variance of $$39.9$$. I'd check the [effective sample size and Monte Carlo standard error](https://mc-stan.org/docs/reference-manual/analysis.html) for that estimate, count the time spent computing gradients, and check for divergences in HMC.

For this Gaussian, we can solve the original problem by rotating the axes 45 degrees. Let

$$
U=\frac{X_1+X_2}{\sqrt{2}},\qquad
V=\frac{X_1-X_2}{\sqrt{2}}.
$$

Now $$U$$ and $$V$$ are independent Gaussians with variances $$39.9$$ and $$0.1$$. A single Gibbs sweep in these coordinates gives an independent draw. The same method that remembered its starting point after 100 sweeps in the original coordinates forgets it in one.

That is the result I keep coming back to. Before spending more time tuning a sampler, **look at the directions in which the variables move together**. Sometimes a change of coordinates solves the problem.

_For a deeper look at how geometry shapes HMC, I recommend Michael Betancourt's [A Conceptual Introduction to Hamiltonian Monte Carlo](https://arxiv.org/abs/1701.02434)._
