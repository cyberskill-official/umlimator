package umlimator.enterprise

import rego.v1

# 1. no-circular-dependencies: forbid SCC cycles in architecture dependency graph
deny contains violation if {
	some cycle in input.metrics.cycles
	count(cycle.nodeIds) > 0
	violation := {
		"rule": "no-circular-dependencies",
		"severity": "error",
		"message": sprintf("Circular dependency detected across nodes: %s", [concat(" -> ", cycle.nodeIds)]),
		"targets": [{"type": "node", "id": id} | some id in cycle.nodeIds],
	}
}

# 2. no-public-db-access: forbid direct edges from public/dmz/external nodes to databases/data stores
is_public_or_dmz(edge) if {
	edge.fromExternal == true
}

is_public_or_dmz(edge) if {
	edge.fromTier in {"public", "dmz", "external"}
}

deny contains violation if {
	some edge in input.edges
	is_public_or_dmz(edge)
	edge.toIsDatabase == true
	violation := {
		"rule": "no-public-db-access",
		"severity": "error",
		"message": sprintf("Public/external node \"%s\" directly accesses database \"%s\"", [edge.from, edge.to]),
		"targets": [
			{"type": "node", "id": edge.from},
			{"type": "node", "id": edge.to},
		],
	}
}

# 3. require-auth-on-external: external/public ingress must be authenticated
deny contains violation if {
	some edge in input.edges
	edge.fromExternal == true
	not edge.toExternal
	not edge.authenticated
	not edge.toHasAuth
	violation := {
		"rule": "require-auth-on-external",
		"severity": "error",
		"message": sprintf("External edge \"%s\" -> \"%s\" lacks authentication controls", [edge.from, edge.to]),
		"targets": [{"type": "node", "id": edge.to}],
	}
}

# 4. max-blast-radius: cap downstream blast radius per node
default max_blast_radius := 10

max_blast_radius := input.config.maxBlastRadius if {
	input.config.maxBlastRadius
}

warn contains violation if {
	some node in input.nodes
	br := input.metrics.blastRadius[node.id]
	br.downstreamCount > max_blast_radius
	violation := {
		"rule": "max-blast-radius",
		"severity": "warning",
		"message": sprintf("Node \"%s\" downstream blast radius (%d) exceeds limit (%d)", [node.id, br.downstreamCount, max_blast_radius]),
		"targets": [{"type": "node", "id": node.id}],
	}
}

# 5. owner-required: internal components must declare an owning team
warn contains violation if {
	some node in input.nodes
	not node.external
	not node.owner
	violation := {
		"rule": "owner-required",
		"severity": "warning",
		"message": sprintf("Node \"%s\" is missing an owner assignment", [node.id]),
		"targets": [{"type": "node", "id": node.id}],
	}
}

# 6. tier-isolation: forbid public/dmz direct reach into restricted/pci/data tiers
forbidden_tier_pair(from_tier, to_tier) if {
	from_tier in {"public", "dmz", "external"}
	to_tier in {"data", "restricted", "pci", "pci-dss"}
}

deny contains violation if {
	some edge in input.edges
	edge.fromTier != null
	edge.toTier != null
	forbidden_tier_pair(edge.fromTier, edge.toTier)
	violation := {
		"rule": "tier-isolation",
		"severity": "error",
		"message": sprintf("Tier isolation violated: \"%s\" (tier=%s) connects directly to \"%s\" (tier=%s)", [edge.from, edge.fromTier, edge.to, edge.toTier]),
		"targets": [
			{"type": "node", "id": edge.from},
			{"type": "node", "id": edge.to},
		],
	}
}

# 7. approved-services-only: validate cloud/service catalog when allowlist is configured
deny contains violation if {
	count(input.config.approvedServices) > 0
	some node in input.nodes
	not node.external
	node.service != null
	not node.service in input.config.approvedServices
	violation := {
		"rule": "approved-services-only",
		"severity": "error",
		"message": sprintf("Node \"%s\" uses unapproved service/technology \"%s\"", [node.id, node.service]),
		"targets": [{"type": "node", "id": node.id}],
	}
}
