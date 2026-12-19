# How to write each diagram type

<!-- Read by tools/gallery.mjs: each "## <type id> ..." section below is the "How to write it" part of the page of each type it names, docs/types/<id>.md. Its links are relative to docs/types/. The shared fields (the element envelope, typed views, UmlPresent, shared UML props) are on docs/api/typed-diagrams.md. -->

## uml-class

`diagram: 'uml.class'`.

| Type | Values |
|---|---|
| `UmlClassElementType` | `uml.Class`, `uml.Interface`, `uml.Enumeration`, `uml.DataType`, `uml.PrimitiveType`, `uml.Package`, `uml.Comment` |
| `UmlClassMemberType` | `uml.Property`, `uml.Operation`, `uml.EnumerationLiteral` |
| `UmlClassLineType` | `uml.Association`, `uml.Generalization`, `uml.InterfaceRealization`, `uml.Dependency`, `uml.CommentLink` (from client to supplier) |
| `UmlClassifierProps` | `isAbstract`, `stereotypes`; on a `uml.Class`, `associationClass`: the id of the `uml.Association` it is the association class of, drawn joined to the middle of that line by a dashed line |
| `UmlPropertyProps` | `visibility`, `valueType`, `multiplicity`, `default`, `isStatic`, `isDerived`, `stereotypes`: `+ {static} /total: Money [1] = 0` as fields |
| `UmlOperationProps` | `visibility`, `parameters` (`name`, `valueType`, `direction`), `returnType`, `isStatic`, `isAbstract`, `stereotypes` |
| `UmlLineProps` | `ends.from` and `ends.to`, each a `UmlAssociationEnd`; `stereotypes` |
| `UmlAssociationEnd` | `role`, `multiplicity` (`1`, `*`, `n..m`, `n..*`), `aggregation` (`none`, `shared`, `composite`), `navigable` |

## uml-object

`diagram: 'uml.object'`.

| Type | Values |
|---|---|
| `UmlObjectElementType` | `uml.InstanceSpecification`, `uml.Package`, `uml.Comment` |
| `UmlObjectMemberType` | `uml.Slot` |
| `UmlObjectLineType` | `uml.Link`, `uml.CommentLink` |
| `UmlInstanceProps` | `classifier` (by name or qualified name, as text), `stereotypes` |
| `UmlSlotProps` | `value`, as text |
| `UmlLinkProps` | `association`, the roles at `ends.from` and `ends.to`, `stereotypes` |

## uml-package

`diagram: 'uml.package'`.

| Type | Values |
|---|---|
| `UmlPackageElementType` | `uml.Package`, `uml.Class`, `uml.Interface`, `uml.Enumeration`, `uml.DataType`, `uml.PrimitiveType`, `uml.Comment` |
| `UmlPackageLineType` | `uml.PackageImport`, `uml.PackageMerge`, `uml.Dependency`, `uml.CommentLink` |
| `UmlPackageImportProps` | `visibility`: `public` (drawn «import», the default) or `private` («access») |

## uml-sequence

`diagram: 'uml.sequence'`. Lifelines are listed left to right in `nodeIds`; messages and interaction uses are inline in the view's `edges`, in time order; combined fragments are in the view's `fragments`, each with its operands as `members`.

| Type | Values |
|---|---|
| `UmlSequenceElementType` | `uml.Lifeline`, `uml.InteractionUse`, `uml.CombinedFragment` |
| `UmlSequenceMemberType` | `uml.InteractionOperand` (its `label` the guard) |
| `UmlSequenceLineType` | `uml.Message` |
| `UmlLifelineProps` | `represents` (drawn `name : Type`), `stereotypes` (`actor` draws «actor») |
| `UmlMessageSort` | `call`, `async`, `reply`, `create`, `delete`. Write one on every message: a message with no `sort` is drawn as a call, and `validate()` says so |
| `UmlMessageProps` | `sort`, `replyTo` (the call a reply answers), `stereotypes` |
| `UmlInteractionUseProps` | `covers` (lifeline ids), `refersTo` (a view) |
| `UmlInteractionOperator` | `alt`, `opt`, `loop`, `par`, `break` |
| `UmlCombinedFragmentProps` | `operator` |

## uml-communication

`diagram: 'uml.communication'`. The view's `edges` lists connectors, then messages in order; message numbers are derived. Message props are `UmlMessageProps`.

| Type | Values |
|---|---|
| `UmlCommunicationElementType` | `uml.Lifeline` |
| `UmlCommunicationLineType` | `uml.Connector`, `uml.Message` |

## uml-use-case

`diagram: 'uml.use-case'`.

| Type | Values |
|---|---|
| `UmlUseCaseElementType` | `uml.Actor`, `uml.UseCase`, `uml.Subject`, `uml.Comment` |
| `UmlUseCaseMemberType` | `uml.ExtensionPoint` |
| `UmlUseCaseLineType` | `uml.Association`, `uml.Include`, `uml.Extend`, `uml.Generalization`, `uml.CommentLink` |
| `UmlExtendProps` | `extensionPoints` (ids, one at least), `condition`, `stereotypes` |

## uml-activity

`diagram: 'uml.activity'`. A node's `parent` is its partition, drawn as a lane.

| Type | Values |
|---|---|
| `UmlActivityElementType` | `uml.InitialNode`, `uml.ActivityFinalNode`, `uml.FlowFinalNode`, `uml.Action`, `uml.CallBehaviorAction`, `uml.SendSignalAction`, `uml.AcceptEventAction`, `uml.DecisionNode`, `uml.MergeNode`, `uml.ForkNode`, `uml.JoinNode`, `uml.ObjectNode`, `uml.DataStoreNode`, `uml.ActivityPartition`, `uml.Comment` |
| `UmlActivityLineType` | `uml.ControlFlow`, `uml.ObjectFlow`, `uml.CommentLink` |
| `UmlFlowProps` | `guard` (drawn `name [guard]`), `stereotypes` |

## uml-state-machine

`diagram: 'uml.state-machine'`. A substate's `parent` is its state, or a `uml.Region` member of that state; substates, and the pseudostates inside a region, are listed in `nodeIds` like any other element. An internal transition is a `uml.InternalTransition` member of its state, with `props.trigger`, `props.guard` and `props.effect` as a transition has them: its `label` is not read.

| Type | Values |
|---|---|
| `UmlStateMachineElementType` | `uml.State`, `uml.Pseudostate`, `uml.FinalState`, `uml.Comment` |
| `UmlStateMachineMemberType` | `uml.Region`, `uml.InternalTransition` |
| `UmlStateMachineLineType` | `uml.Transition`, `uml.CommentLink` |
| `UmlStateProps` | `entry`, `do`, `exit`, `stereotypes` |
| `UmlPseudostateKind` | `initial`, `choice`, `junction`, `fork`, `join`, `shallowHistory`, `deepHistory`, `terminate` |
| `UmlPseudostateProps` | `kind`, `stereotypes` |
| `UmlTransitionProps` | `trigger`, `guard`, `effect` (drawn `trigger [guard] / effect`), `stereotypes` |

## uml-interaction-overview

`diagram: 'uml.interaction-overview'`. Flows take `UmlFlowProps`; an interaction use's or inline interaction's `opensView` names a `uml.sequence` view.

| Type | Values |
|---|---|
| `UmlInteractionOverviewElementType` | `uml.InitialNode`, `uml.ActivityFinalNode`, `uml.FlowFinalNode`, `uml.DecisionNode`, `uml.MergeNode`, `uml.ForkNode`, `uml.JoinNode`, `uml.InteractionUse`, `uml.Interaction`, `uml.Comment` |
| `UmlInteractionOverviewLineType` | `uml.ControlFlow`, `uml.CommentLink` |

## uml-component

`diagram: 'uml.component'`.

| Type | Values |
|---|---|
| `UmlComponentElementType` | `uml.Component`, `uml.Interface`, `uml.Artifact`, `uml.Package`, `uml.Comment` |
| `UmlComponentMemberType` | `uml.Port` |
| `UmlComponentLineType` | `uml.InterfaceRealization`, `uml.ComponentRealization`, `uml.Usage`, `uml.Connector`, `uml.Dependency`, `uml.Manifestation`, `uml.CommentLink` |
| `UmlPortProps` | `valueType` (drawn `name : Type`), `stereotypes` |
| `UmlConnectorProps` | `kind` (`assembly`, the default, or `delegation`); in a composite structure view, `ends.from.part` or `ends.to.part`; `stereotypes` |
| `UmlStructurePresent` | `as: 'ball'` (an interface as a ball), a port's `side`, and on a part each of its type's `ports`' sides |

## uml-deployment

`diagram: 'uml.deployment'`.

| Type | Values |
|---|---|
| `UmlDeploymentElementType` | `uml.Node`, `uml.Device`, `uml.ExecutionEnvironment`, `uml.Artifact`, `uml.DeploymentSpecification`, `uml.Component`, `uml.Comment` |
| `UmlDeploymentLineType` | `uml.Deployment`, `uml.Manifestation`, `uml.CommunicationPath`, `uml.Dependency`, `uml.CommentLink` |

## uml-composite-structure

`diagram: 'uml.composite-structure'`. The view's `subject` is drawn as a box holding its parts and collaboration uses. `nodeIds` lists the subject, each collaboration use (its `parent` the subject) and each comment: a collaboration use the view does not list is not drawn, nor are its role bindings. Parts and ports are members of their class, drawn with it, and need no listing. A connector that ends on a port of a part has that port's id (a member of the part's type) as its `from` or `to`, and the part in `props.ends.from.part` or `props.ends.to.part`; an end on a part itself, or on a port of the subject, names no part.

| Type | Values |
|---|---|
| `UmlCompositeStructureElementType` | `uml.Class`, `uml.Component`, `uml.Collaboration`, `uml.CollaborationUse`, `uml.Comment` |
| `UmlCompositeStructureMemberType` | `uml.Property` (a part or role), `uml.Port` |
| `UmlCompositeStructureLineType` | `uml.Connector`, `uml.RoleBinding`, `uml.CommentLink` |
| `UmlPartProps` | `valueType`, `multiplicity`, `aggregation` (`composite`, `shared`: drawn dashed), `stereotypes` |
| `UmlCollaborationUseProps` | `collaboration`, `stereotypes` |

## uml-profile

`diagram: 'uml.profile'`.

| Type | Values |
|---|---|
| `UmlProfileElementType` | `uml.Profile`, `uml.Stereotype`, `uml.MetaclassReference`, `uml.Enumeration`, `uml.Package`, `uml.Comment` |
| `UmlProfileMemberType` | `uml.Property` (a tag definition), `uml.EnumerationLiteral` |
| `UmlProfileLineType` | `uml.Extension`, `uml.ProfileApplication`, `uml.Generalization`, `uml.CommentLink` |
| `UmlStereotypeProps` | `isAbstract` |
| `UmlExtensionProps` | `isRequired` |

## uml-timing

`diagram: 'uml.timing'`. Lifelines are listed top to bottom in `nodeIds`; messages are inline in the view's `edges`; changes and constraints are in its `timeline`.

| Type | Values |
|---|---|
| `UmlTimingElementType` | `uml.Lifeline` |
| `UmlTimingLineType` | `uml.Message` |
| `UmlTimingLifelineProps` | `represents`, `states` (top to bottom), `stereotypes` |
| `UmlTimingMessageProps` | `sort` (`call`, `async`, `reply`), `replyTo`, `sentAt`, `receivedAt`, `stereotypes` |
| `UmlTimeline` | `unit`, `changes`, `constraints` |
| `UmlTimingChange` | `{ id, lifeline, at, state }` |
| `UmlTimingConstraint` | `{ id, type, from, to, label }`, `type` `uml.DurationConstraint` or `uml.TimeConstraint` |
| `UmlTimingPresent` | `as: 'values'`: a value lifeline |

## uml-information-flow

`diagram: 'uml.information-flow'`.

| Type | Values |
|---|---|
| `UmlInformationFlowElementType` | `uml.Class`, `uml.Interface`, `uml.Component`, `uml.Actor`, `uml.InformationItem`, `uml.Comment` |
| `UmlInformationFlowLineType` | `uml.InformationFlow`, `uml.CommentLink` |
| `UmlInformationFlowProps` | `conveyed` (ids of items or classifiers) |

## er

`diagram: 'er'`. `notation`: `crowsfoot` (default) or `idef1x`.

| Type | Values |
|---|---|
| `ErElementType` | `er.Entity`, `uml.Comment` |
| `ErMemberType` | `er.Column` |
| `ErLineType` | `er.Relationship` (from the referenced entity to the referring one), `uml.CommentLink` |
| `ErColumnProps` | `dataType`, `primaryKey`, `foreignKey`, `references` (a column id), `nullable`, `unique` |
| `ErRelationshipProps` | `identifying`, `ends.from.multiplicity`, `ends.to.multiplicity` |

## flowchart

`diagram: 'flowchart'`. Laid out down by default.

| Type | Values |
|---|---|
| `FlowchartElementType` | `flow.Terminator`, `flow.Process`, `flow.Decision`, `flow.InputOutput`, `flow.PredefinedProcess`, `flow.Document`, `flow.Database`, `flow.ManualInput`, `flow.Delay`, `flow.Connector`, `uml.Comment` |
| `FlowchartLineType` | `flow.Flow`, `uml.CommentLink` |

## dfd

`diagram: 'dfd'`. `notation`: `yourdon` (default) or `gane-sarson`. A process's `opensView` names its level.

| Type | Values |
|---|---|
| `DfdElementType` | `dfd.Process`, `dfd.DataStore`, `dfd.ExternalEntity`, `uml.Comment` |
| `DfdLineType` | `dfd.DataFlow`, `uml.CommentLink` |
| `DfdNumberProps` | `number` (`1`, `1.2`, `D1`) |

## c4

`diagram` one of the six `C4ViewType` values.

| Type | Values |
|---|---|
| `C4ViewType` | `c4.landscape`, `c4.context`, `c4.container`, `c4.component`, `c4.dynamic`, `c4.deployment` |
| `C4ElementType` | `c4.Person`, `c4.SoftwareSystem`, `c4.Container`, `c4.Component`, `c4.DeploymentNode`, `c4.ContainerInstance`, `uml.Comment` |
| `C4LineType` | `c4.Relationship` (its `label` the description), `uml.CommentLink` |
| `C4ElementProps` | `description`, `technology`, `external`, `shape` (a card [`Shape`](../api/model-and-schema.md#shape) other than `node`, which is the deployment view's: `box`, `person`, `robot`, `browser`, `window`, `terminal`, `mobile`, `cylinder`, `pipe`, `folder`, `document` or `hexagon`; any other name draws the default, `person` for a person and `box` for the rest), `container` (an instance's container) |
| `C4RelationshipProps` | `technology` |

## sysml-requirement sysml-block-definition sysml-internal-block sysml-parametric

`diagram` one of the four `SysmlViewType` values. In an internal block or a parametric view, `nodeIds` lists the subject only: its parts, ports, value properties and constraint properties are members, drawn with it. A connector or binding that ends on a port or parameter of a part's or constraint property's type has that member's id as its `from` or `to`, and the part or constraint property in `props.ends.from.part` or `props.ends.to.part`. An end on the subject's own port or value property names no part; a binding between the parameters of two constraint properties names both.

| Type | Values |
|---|---|
| `SysmlViewType` | `sysml.requirement`, `sysml.block-definition`, `sysml.internal-block`, `sysml.parametric` |
| `SysmlElementType` | `sysml.Requirement`, `sysml.TestCase`, `sysml.Block`, `sysml.InterfaceBlock`, `sysml.ConstraintBlock`, `sysml.ValueType`, `uml.Package`, `uml.Comment` |
| `SysmlMemberType` | `sysml.PartProperty`, `sysml.ReferenceProperty`, `sysml.ValueProperty`, `sysml.ConstraintProperty`, `sysml.Port`, `sysml.FlowProperty`, `sysml.ConstraintParameter`, `uml.Operation` |
| `SysmlLineType` | `sysml.DeriveReqt`, `sysml.Satisfy`, `sysml.Verify`, `sysml.Refine`, `sysml.Trace`, `sysml.Copy`, `sysml.Connector`, `sysml.BindingConnector`, `uml.Association`, `uml.Generalization`, `uml.Dependency`, `uml.CommentLink` |
| `SysmlRequirementProps` | `reqId`, `text`, `risk` (`low`, `medium`, `high`), `verifyMethod`, `stereotypes` |
| `SysmlClassifierProps` | `constraint` (a constraint block's), `unit`, `quantityKind` (a value type's) |
| `SysmlPortProps` | `kind` (`proxy`, `full`), `valueType` (`~` before it conjugates) |
| `SysmlFlowPropertyProps` | `direction` (`in`, `out`, `inout`), `valueType` |
| `SysmlConnectorProps` | `ends.from.part`, `ends.to.part`, `itemFlow` |
| `SysmlItemFlow` | `{ item, direction }`, `direction` `from-to` or `to-from` |

## mindmap

`diagram: 'mindmap'`. Topics only, the tree by `parent`; a first-level topic's half in `present.<id>.side`.

| Type | Values |
|---|---|
| `MindmapElementType` | `mindmap.Topic` |

## gcp azure aws

`diagram: 'gcp'`, `'azure'` or `'aws'`. Groups own what they hold by `parent`. A service's icon is drawn from the model's `icons` table at `<pack>/<props.icon>`, else as a glyph with its full name; the module never fetches an icon. `props.icon` is an id of the vendor's icon pack: with the pack fetched, `python3 umlimator.py pack ids aws lambda` lists the ids that hold a word, and `render` warns of an id the pack has no icon of and names the nearest ones. With no pack fetched no id is checked, and every card draws a glyph ([Icons and icon packs](../use/icon-packs.md)).

| Type | Values |
|---|---|
| `GcpElementType` | `gcp.Zone`, `gcp.Product`, `gcp.User` |
| `GcpLineType` | `gcp.Path` |
| `AzureElementType` | `azure.Group`, `azure.Service` |
| `AzureLineType` | `azure.Connector` |
| `AwsElementType` | `aws.Group`, `aws.Service`, `aws.Resource` |
| `AwsLineType` | `aws.Connection` |
| `CloudElementProps` | `zoneType` (on `gcp.Zone`), `groupType` (on `azure.Group` and `aws.Group`), `icon` (the pinned pack's own id, such as `Cloud-Run`) |

## bpmn

`diagram: 'bpmn'`. A pool owns its lanes as members; a flow node's `parent` is its innermost lane, its pool, its sub-process or none.

| Type | Values |
|---|---|
| `BpmnElementType` | `bpmn.Participant`, `bpmn.Task`, `bpmn.SubProcess`, `bpmn.CallActivity`, `bpmn.StartEvent`, `bpmn.EndEvent`, `bpmn.IntermediateCatchEvent`, `bpmn.IntermediateThrowEvent`, `bpmn.BoundaryEvent`, `bpmn.ExclusiveGateway`, `bpmn.ParallelGateway`, `bpmn.DataObject`, `bpmn.DataStoreReference`, `bpmn.TextAnnotation`, `bpmn.Group` |
| `BpmnMemberType` | `bpmn.Lane` |
| `BpmnLineType` | `bpmn.SequenceFlow`, `bpmn.MessageFlow`, `bpmn.Association`, `bpmn.DataAssociation` |
| `BpmnElementProps` | `documentation`, `processRef`, `taskType` (`none`, `user`, `service`), `definition` (`none`, `message`, `timer`, `terminate`), `attachedTo`, `cancelActivity`, `calledElement`, `dataStoreRef`, `categoryValueRef`, `default` (an exclusive gateway's or an activity's default flow: the id of one of its sequence flows out) |
| `BpmnLineProps` | `documentation`, `direction` (`none`, `one`, `both`: an association's arrowheads) |

<!-- PACK_TYPES_START -->

## ea-archimate

`diagram: 'ea.archimate'`.

| Type | Values |
|---|---|
| `EaArchimateElementType` | `ea.Stakeholder`, `ea.Driver`, `ea.Goal`, `ea.Requirement`, `ea.Constraint`, `ea.Capability`, `ea.ValueStream`, `ea.CourseOfAction`, `ea.Resource`, `ea.BusinessActor`, `ea.BusinessRole`, `ea.BusinessProcess`, `ea.BusinessService`, `ea.BusinessObject`, `ea.ApplicationComponent`, `ea.ApplicationService`, `ea.ApplicationInterface`, `ea.DataObject`, `ea.Node`, `ea.Device`, `ea.SystemSoftware`, `ea.TechnologyService`, `ea.Artifact`, `ea.Equipment`, `ea.Facility`, `ea.Grouping`, `ea.Location` |
| `EaArchimateLineType` | `ea.Serving`, `ea.Realization`, `ea.Assignment`, `ea.Composition`, `ea.Aggregation`, `ea.Access`, `ea.Flow`, `ea.Triggering`, `ea.Influence`, `ea.Association` |
| `ea.Stakeholder` | `stereotype`, `description` |
| `ea.Driver` | `stereotype`, `description` |
| `ea.Goal` | `stereotype`, `description` |
| `ea.Requirement` | `stereotype`, `description` |
| `ea.Constraint` | `stereotype`, `description` |
| `ea.Capability` | `stereotype`, `description` |
| `ea.ValueStream` | `stereotype`, `description` |
| `ea.CourseOfAction` | `stereotype`, `description` |
| `ea.Resource` | `stereotype`, `description` |
| `ea.BusinessActor` | `stereotype`, `description` |
| `ea.BusinessRole` | `stereotype`, `description` |
| `ea.BusinessProcess` | `stereotype`, `description` |
| `ea.BusinessService` | `stereotype`, `description` |
| `ea.BusinessObject` | `stereotype`, `description` |
| `ea.ApplicationComponent` | `stereotype`, `description` |
| `ea.ApplicationService` | `stereotype`, `description` |
| `ea.ApplicationInterface` | `stereotype`, `description` |
| `ea.DataObject` | `stereotype`, `description` |
| `ea.Node` | `stereotype`, `description` |
| `ea.Device` | `stereotype`, `description` |
| `ea.SystemSoftware` | `stereotype`, `description` |
| `ea.TechnologyService` | `stereotype`, `description` |
| `ea.Artifact` | `stereotype`, `description` |
| `ea.Equipment` | `stereotype`, `description` |
| `ea.Facility` | `stereotype`, `description` |
| `ea.Grouping` | `stereotype`, `description` |
| `ea.Location` | `stereotype`, `description` |

## ea-capability-map

`diagram: 'ea.capability-map'`.

| Type | Values |
|---|---|
| `EaCapabilityMapElementType` | `ea.CapabilityGroup`, `ea.Capability` |
| `EaCapabilityMapLineType` | `ea.Dependency` |
| `ea.CapabilityGroup` | `owner` |
| `ea.Capability` | `level`, `maturity`, `heat`, `status`, `owner` |

## ea-it-state

`diagram: 'ea.it-state'`.

| Type | Values |
|---|---|
| `EaItStateElementType` | `ea.Domain`, `ea.Application`, `ea.Platform`, `ea.Database`, `ea.Integration`, `ea.ExternalSystem`, `ea.LegacySystem` |
| `EaItStateLineType` | `ea.IntegrationFlow`, `ea.DataFeed` |
| `ea.Domain` | `owner` |
| `ea.Application` | `lifecycle`, `tech`, `owner` |
| `ea.Platform` | `lifecycle`, `tech` |
| `ea.Database` | `lifecycle`, `tech` |
| `ea.Integration` | `tech` |
| `ea.ExternalSystem` | `owner` |
| `ea.LegacySystem` | `lifecycle`, `owner` |
| `ea.IntegrationFlow` | `protocol` |
| `ea.DataFeed` | `protocol` |

## ea-arch-delta

`diagram: 'ea.arch-delta'`.

| Type | Values |
|---|---|
| `EaArchDeltaElementType` | `ea.Zone`, `ea.SystemNode`, `ea.ServiceNode`, `ea.DataNode` |
| `EaArchDeltaLineType` | `ea.DeltaFlow` |
| `ea.Zone` | `state` |
| `ea.SystemNode` | `state`, `phase`, `target` |
| `ea.ServiceNode` | `state`, `phase`, `target` |
| `ea.DataNode` | `state`, `phase` |
| `ea.DeltaFlow` | `state` |

## ea-control-stack

`diagram: 'ea.control-stack'`.

| Type | Values |
|---|---|
| `EaControlStackElementType` | `ea.ControlLayer`, `ea.Control`, `ea.Policy` |
| `EaControlStackLineType` | `ea.Enforces`, `ea.Mitigates` |
| `ea.ControlLayer` | `order`, `domain` |
| `ea.Control` | `controlId`, `framework`, `coverage`, `automated` |
| `ea.Policy` | `framework`, `coverage` |

## ea-rbac-matrix

`diagram: 'ea.rbac-matrix'`.

| Type | Values |
|---|---|
| `EaRbacMatrixElementType` | `ea.Subject`, `ea.Resource` |
| `EaRbacMatrixLineType` | `ea.Permission` |
| `ea.Subject` | `scope` |
| `ea.Resource` | `classification` |
| `ea.Permission` | `effect`, `actions` |

## sec-threat-model

`diagram: 'sec.threat-model'`.

| Type | Values |
|---|---|
| `SecThreatModelElementType` | `sec.TrustBoundary`, `sec.Actor`, `sec.Process`, `sec.DataStore`, `sec.Asset`, `sec.Threat`, `sec.Mitigation` |
| `SecThreatModelLineType` | `sec.DataFlow`, `sec.AttackPath`, `sec.Mitigates` |
| `sec.TrustBoundary` | `zone` |
| `sec.Threat` | `stride`, `severity`, `mitigated` |
| `sec.DataFlow` | `protocol`, `encrypted`, `authenticated` |

## infra-k8s

`diagram: 'infra.k8s'`.

| Type | Values |
|---|---|
| `InfraK8sElementType` | `k8s.Cluster`, `k8s.Namespace`, `k8s.Ingress`, `k8s.Service`, `k8s.Deployment`, `k8s.StatefulSet`, `k8s.Pod`, `k8s.HPA`, `k8s.PVC`, `k8s.ConfigMap`, `k8s.Secret` |
| `InfraK8sLineType` | `k8s.RoutesTo`, `k8s.Selects`, `k8s.Mounts`, `k8s.Scales`, `k8s.Reads` |
| `k8s.Service` | `serviceType` |
| `k8s.Deployment` | `replicas`, `image` |
| `k8s.HPA` | `minReplicas`, `maxReplicas` |
| `k8s.PVC` | `size` |
| `k8s.RoutesTo` | `port` |

## infra-network

`diagram: 'infra.network'`.

| Type | Values |
|---|---|
| `InfraNetworkElementType` | `net.Region`, `net.VPC`, `net.Subnet`, `net.Gateway`, `net.Firewall`, `net.LoadBalancer`, `net.Router`, `net.Endpoint` |
| `InfraNetworkLineType` | `net.Route`, `net.Peering`, `net.Tunnel`, `net.Allows`, `net.Blocks` |
| `net.VPC` | `cidr` |
| `net.Subnet` | `cidr`, `tier`, `az` |
| `net.Firewall` | `rules` |
| `net.Route` | `cidr` |

## infra-rack

`diagram: 'infra.rack'`.

| Type | Values |
|---|---|
| `InfraRackElementType` | `rack.Cabinet`, `rack.Device` |
| `InfraRackLineType` | `rack.Link` |
| `rack.Cabinet` | `totalU`, `location` |
| `rack.Device` | `deviceType`, `uStart`, `uHeight`, `powerW` |
| `rack.Link` | `speed`, `media` |

## data-medallion

`diagram: 'data.medallion'`.

| Type | Values |
|---|---|
| `DataMedallionElementType` | `data.Zone`, `data.Source`, `data.BronzeTable`, `data.SilverTable`, `data.GoldTable`, `data.QualityPolicy` |
| `DataMedallionLineType` | `data.Ingests`, `data.Transforms`, `data.EnforcesQuality`, `data.Publishes` |
| `data.Zone` | `tier` |
| `data.BronzeTable` | `format`, `owner` |
| `data.SilverTable` | `format`, `sla` |
| `data.GoldTable` | `format`, `sla` |
| `data.QualityPolicy` | `rules`, `onFail` |

## data-dp-integration

`diagram: 'data.dp-integration'`.

| Type | Values |
|---|---|
| `DataDpIntegrationElementType` | `data.SourceSystem`, `data.IngestionPipeline`, `data.DataProduct`, `data.Catalog`, `data.Consumer` |
| `DataDpIntegrationLineType` | `data.Stream`, `data.Batch`, `data.API`, `data.Contract` |
| `data.DataProduct` | `domain`, `sla`, `owner`, `contract` |
| `data.SourceSystem` | `owner` |
| `data.Consumer` | `owner` |

## data-db-schema

`diagram: 'data.db-schema'`.

| Type | Values |
|---|---|
| `DataDbSchemaElementType` | `data.Schema`, `data.Table`, `data.View`, `data.MaterializedView` |
| `DataDbSchemaLineType` | `data.ForeignKey`, `data.ViewSource` |
| `data.Column` | `dataType`, `primaryKey`, `foreignKey`, `references`, `unique`, `nullable` |
| `data.Index` | `method`, `unique` |
| `data.Constraint` | `kind`, `expression` |
| `data.ForeignKey` | `fromColumn`, `toColumn`, `onDelete` |

## data-event-modeling

`diagram: 'data.event-modeling'`.

| Type | Values |
|---|---|
| `DataEventModelingElementType` | `em.UIView`, `em.Trigger`, `em.Command`, `em.Processor`, `em.Automation`, `em.Event`, `em.ReadModel`, `em.Swimlane` |
| `DataEventModelingLineType` | `em.Triggers`, `em.Produces`, `em.Projects`, `em.Reads`, `em.Reacts` |
| `em.Command` | `step`, `slice` |
| `em.Event` | `step`, `slice` |
| `em.ReadModel` | `step`, `slice` |
| `em.UIView` | `step`, `actor` |

## data-event-storming

`diagram: 'data.event-storming'`.

| Type | Values |
|---|---|
| `DataEventStormingElementType` | `es.BoundedContext`, `es.DomainEvent`, `es.Command`, `es.Aggregate`, `es.Actor`, `es.Policy`, `es.ReadModel`, `es.ExternalSystem`, `es.Hotspot` |
| `DataEventStormingLineType` | `es.Flow` |
| `es.DomainEvent` | `notes` |
| `es.Command` | `notes` |
| `es.Aggregate` | `notes` |
| `es.Actor` | `notes` |
| `es.Policy` | `notes` |
| `es.ReadModel` | `notes` |
| `es.ExternalSystem` | `notes` |
| `es.Hotspot` | `notes` |

## chart-sankey

`diagram: 'chart.sankey'`.

| Type | Values |
|---|---|
| `ChartSankeyElementType` | `chart.Stage` |
| `ChartSankeyLineType` | `chart.Flow` |
| `chart.Stage` | `column`, `value` |
| `chart.Flow` | `value` |

## chart-bar

`diagram: 'chart.bar'`.

| Type | Values |
|---|---|
| `ChartBarElementType` | `chart.Bar`, `chart.BarGroup` |
| `ChartBarLineType` | none |
| `chart.Bar` | `value`, `series`, `category` |

## chart-line

`diagram: 'chart.line'`.

| Type | Values |
|---|---|
| `ChartLineElementType` | `chart.Point`, `chart.Series` |
| `ChartLineLineType` | none |
| `chart.Point` | `series`, `x`, `y` |

## chart-scatter

`diagram: 'chart.scatter'`.

| Type | Values |
|---|---|
| `ChartScatterElementType` | `chart.Point`, `chart.Bubble` |
| `ChartScatterLineType` | none |
| `chart.Bubble` | `x`, `y`, `size`, `category` |

## chart-heatmap

`diagram: 'chart.heatmap'`.

| Type | Values |
|---|---|
| `ChartHeatmapElementType` | `chart.Cell` |
| `ChartHeatmapLineType` | none |
| `chart.Cell` | `row`, `col`, `value` |

## chart-treemap

`diagram: 'chart.treemap'`.

| Type | Values |
|---|---|
| `ChartTreemapElementType` | `chart.Group`, `chart.Tile` |
| `ChartTreemapLineType` | none |
| `chart.Tile` | `value` |

## chart-waterfall

`diagram: 'chart.waterfall'`.

| Type | Values |
|---|---|
| `ChartWaterfallElementType` | `chart.Step` |
| `ChartWaterfallLineType` | none |
| `chart.Step` | `kind`, `value` |

## chart-unit-grid

`diagram: 'chart.unit-grid'`.

| Type | Values |
|---|---|
| `ChartUnitGridElementType` | `chart.Segment` |
| `ChartUnitGridLineType` | none |
| `chart.Segment` | `value`, `category` |

## ops-swimlane

`diagram: 'ops.swimlane'`.

| Type | Values |
|---|---|
| `OpsSwimlaneElementType` | `ops.Lane`, `ops.Start`, `ops.Step`, `ops.Decision`, `ops.HandoffGate`, `ops.End` |
| `OpsSwimlaneLineType` | `ops.Handoff`, `ops.Escalation` |
| `ops.Lane` | `order`, `role` |
| `ops.Step` | `lane`, `sla`, `duration` |
| `ops.Handoff` | `sla`, `artifact` |

## ops-service-blueprint

`diagram: 'ops.service-blueprint'`.

| Type | Values |
|---|---|
| `OpsServiceBlueprintElementType` | `ops.Evidence`, `ops.CustomerAction`, `ops.FrontstageAction`, `ops.BackstageAction`, `ops.SupportProcess` |
| `OpsServiceBlueprintLineType` | `ops.Interaction`, `ops.SupportFlow`, `ops.FailPoint` |
| `ops.FrontstageAction` | `touchpoint`, `failPoint` |
| `ops.BackstageAction` | `system`, `failPoint` |

## ops-gantt

`diagram: 'ops.gantt'`.

| Type | Values |
|---|---|
| `OpsGanttElementType` | `ops.Phase`, `ops.Task`, `ops.Milestone` |
| `OpsGanttLineType` | `ops.Dependency` |
| `ops.Task` | `start`, `duration`, `progress`, `assignee` |
| `ops.Milestone` | `start` |
| `ops.Dependency` | `kind`, `lag` |

## ops-schedule-network

`diagram: 'ops.schedule-network'`.

| Type | Values |
|---|---|
| `OpsScheduleNetworkElementType` | `ops.StartMilestone`, `ops.Activity`, `ops.EndMilestone` |
| `OpsScheduleNetworkLineType` | `ops.Precedence` |
| `ops.Activity` | `duration`, `optimistic`, `mostLikely`, `pessimistic` |
| `ops.Precedence` | `lag` |

## ops-kanban

`diagram: 'ops.kanban'`.

| Type | Values |
|---|---|
| `OpsKanbanElementType` | `ops.Column`, `ops.Card` |
| `OpsKanbanLineType` | `ops.BlockedBy`, `ops.Related` |
| `ops.Column` | `order`, `wipLimit` |
| `ops.Card` | `priority`, `blocked`, `blockedReason`, `assignee`, `points` |

## ops-procedure

`diagram: 'ops.procedure'`.

| Type | Values |
|---|---|
| `OpsProcedureElementType` | `ops.Stage`, `ops.Step`, `ops.Gate`, `ops.Checkpoint` |
| `OpsProcedureLineType` | `ops.Next`, `ops.Branch`, `ops.Rollback` |
| `ops.Stage` | `order`, `gate` |
| `ops.Step` | `stepNumber`, `owner`, `duration`, `automated`, `rollback` |
| `ops.Gate` | `owner` |

## strat-wardley

`diagram: 'strat.wardley'`.

| Type | Values |
|---|---|
| `StratWardleyElementType` | `strat.UserNeed`, `strat.Component`, `strat.Anchor`, `uml.Comment` |
| `StratWardleyLineType` | `strat.Dependency`, `strat.Evolution`, `uml.CommentLink` |
| `strat.Component` | `evolution`, `visibility`, `inertia`, `evolveTo` |
| `strat.UserNeed` | `evolution`, `visibility` |

## strat-quadrant

`diagram: 'strat.quadrant'`.

| Type | Values |
|---|---|
| `StratQuadrantElementType` | `strat.Item`, `uml.Comment` |
| `StratQuadrantLineType` | `strat.Move`, `uml.CommentLink` |
| `strat.Item` | `x`, `y`, `size` |

## strat-radar

`diagram: 'strat.radar'`.

| Type | Values |
|---|---|
| `StratRadarElementType` | `strat.Axis`, `strat.Series`, `uml.Comment` |
| `StratRadarLineType` | `strat.Compare`, `uml.CommentLink` |
| `strat.Axis` | `max` |
| `strat.Series` | `tone` |

## strat-polar

`diagram: 'strat.polar'`.

| Type | Values |
|---|---|
| `StratPolarElementType` | `strat.Spoke`, `uml.Comment` |
| `StratPolarLineType` | `strat.Relation`, `uml.CommentLink` |
| `strat.Spoke` | `value`, `angle` |

## strat-journey

`diagram: 'strat.journey'`.

| Type | Values |
|---|---|
| `StratJourneyElementType` | `strat.Stage`, `strat.Step`, `strat.PainPoint`, `uml.Comment` |
| `StratJourneyLineType` | `strat.Flow`, `uml.CommentLink` |
| `strat.Step` | `score`, `painPoint`, `actor` |

## strat-story-map

`diagram: 'strat.story-map'`.

| Type | Values |
|---|---|
| `StratStoryMapElementType` | `strat.Activity`, `strat.Task`, `strat.Story`, `strat.Release`, `uml.Comment` |
| `StratStoryMapLineType` | `strat.Dependency`, `uml.CommentLink` |
| `strat.Story` | `release`, `points` |

## strat-causal-loop

`diagram: 'strat.causal-loop'`.

| Type | Values |
|---|---|
| `StratCausalLoopElementType` | `strat.Variable`, `strat.Stage`, `strat.Node`, `uml.Comment` |
| `StratCausalLoopLineType` | `strat.Reinforce`, `strat.Balance`, `uml.CommentLink` |
| `strat.Variable` | `tone`, `weight` |
| `strat.Reinforce` | `polarity`, `delay` |

## strat-venn

`diagram: 'strat.venn'`.

| Type | Values |
|---|---|
| `StratVennElementType` | `strat.Set`, `strat.Node`, `uml.Comment` |
| `StratVennLineType` | `strat.Intersection`, `strat.Relation`, `uml.CommentLink` |
| `strat.Set` | `tone`, `weight` |

## strat-pyramid

`diagram: 'strat.pyramid'`.

| Type | Values |
|---|---|
| `StratPyramidElementType` | `strat.Tier`, `strat.Node`, `uml.Comment` |
| `StratPyramidLineType` | `strat.Supports`, `strat.Dependency`, `uml.CommentLink` |
| `strat.Tier` | `level`, `pct`, `tone` |

## strat-funnel

`diagram: 'strat.funnel'`.

| Type | Values |
|---|---|
| `StratFunnelElementType` | `strat.Stage`, `strat.Tier`, `uml.Comment` |
| `StratFunnelLineType` | `strat.Flow`, `strat.Conversion`, `uml.CommentLink` |
| `strat.Stage` | `value`, `pct`, `tone` |

## strat-loop-venn-pyramid

`diagram: 'strat.loop-venn-pyramid'` *(backward-compatible alias dispatching by `view.mode`: `'loop'`, `'venn'`, `'pyramid'`, or `'funnel'`)*.

| Type | Values |
|---|---|
| `StratLoopVennPyramidElementType` | `strat.Node`, `strat.Stage`, `strat.Set`, `strat.Tier`, `uml.Comment` |
| `StratLoopVennPyramidLineType` | `strat.Reinforce`, `uml.CommentLink` |
| `strat.Node` | `tone`, `weight` |

## org-chart

`diagram: 'org.chart'`.

| Type | Values |
|---|---|
| `OrgChartElementType` | `org.Person`, `org.Role`, `org.Unit`, `uml.Comment` |
| `OrgChartLineType` | `org.ReportsTo`, `org.DottedLine`, `org.EscalatesTo`, `uml.CommentLink` |
| `org.Person` | `title`, `department`, `assistant` |
| `org.Role` | `title` |

## org-tree

`diagram: 'org.tree'`.

| Type | Values |
|---|---|
| `OrgTreeElementType` | `org.Node`, `uml.Comment` |
| `OrgTreeLineType` | `org.Branch`, `uml.CommentLink` |
| `org.Node` | `subtitle` |

## org-nested

`diagram: 'org.nested'`.

| Type | Values |
|---|---|
| `OrgNestedElementType` | `org.Scope`, `org.Member`, `uml.Comment` |
| `OrgNestedLineType` | `org.Link`, `uml.CommentLink` |
| `org.Scope` | `tone` |

## tech-git-graph

`diagram: 'tech.git-graph'`.

| Type | Values |
|---|---|
| `TechGitGraphElementType` | `tech.Commit`, `uml.Comment` |
| `TechGitGraphLineType` | `tech.Parent`, `tech.Merge`, `tech.Rebase`, `uml.CommentLink` |
| `tech.Commit` | `branch`, `tag`, `type` |

## tech-dependency

`diagram: 'tech.dependency'`.

| Type | Values |
|---|---|
| `TechDependencyElementType` | `tech.Module`, `tech.Package`, `uml.Comment` |
| `TechDependencyLineType` | `tech.Imports`, `uml.CommentLink` |
| `tech.Module` | `layer` |

## tech-packet

`diagram: 'tech.packet'`.

| Type | Values |
|---|---|
| `TechPacketElementType` | `tech.Field`, `uml.Comment` |
| `TechPacketLineType` | `tech.FieldRef`, `uml.CommentLink` |
| `tech.Field` | `bits`, `offset` |

## tech-wavedrom

`diagram: 'tech.wavedrom'`.

| Type | Values |
|---|---|
| `TechWavedromElementType` | `tech.Signal`, `uml.Comment` |
| `TechWavedromLineType` | `tech.Trigger`, `uml.CommentLink` |
| `tech.Signal` | `wave` |

## tech-wireviz

`diagram: 'tech.wireviz'`.

| Type | Values |
|---|---|
| `TechWirevizElementType` | `tech.Connector`, `tech.Cable`, `uml.Comment` |
| `TechWirevizLineType` | `tech.Wire`, `uml.CommentLink` |
| `tech.Connector` | `pinCount`, `gender` |
| `tech.Cable` | `wireCount`, `gauge` |

## sci-sbgn

`diagram: 'sci.sbgn'`.

| Type | Values |
|---|---|
| `SciSbgnElementType` | `sci.Macromolecule`, `sci.SimpleChemical`, `sci.Process`, `sci.Complex`, `sci.Compartment`, `sci.NucleicAcidFeature`, `sci.Phenotype`, `uml.Comment` |
| `SciSbgnLineType` | `sci.Consumption`, `sci.Production`, `sci.Catalysis`, `sci.Inhibition`, `sci.Modulation`, `sci.Stimulation`, `uml.CommentLink` |
| `sci.Compartment` | `notation` |

## sci-axonometric

`diagram: 'sci.axonometric'`.

| Type | Values |
|---|---|
| `SciAxonometricElementType` | `sci.Layer`, `sci.Block`, `uml.Comment` |
| `SciAxonometricLineType` | `sci.VerticalLink`, `uml.CommentLink` |
| `sci.Layer` | `tier`, `ix`, `iy` |
| `sci.Block` | `tier`, `ix`, `iy` |

## sci-exploded

`diagram: 'sci.exploded'`.

| Type | Values |
|---|---|
| `SciExplodedElementType` | `sci.Assembly`, `sci.Part`, `uml.Comment` |
| `SciExplodedLineType` | `sci.ExplodeAxis`, `sci.Fastener`, `uml.CommentLink` |
| `sci.Part` | `offset` |

## ed-timeline

`diagram: 'ed.timeline'`.

| Type | Values |
|---|---|
| `EdTimelineElementType` | `ed.Milestone`, `ed.Era`, `uml.Comment` |
| `EdTimelineLineType` | `ed.Follows`, `uml.CommentLink` |
| `ed.Milestone` | `date` |

## ed-fishbone

`diagram: 'ed.fishbone'`.

| Type | Values |
|---|---|
| `EdFishboneElementType` | `ed.Effect`, `ed.Category`, `ed.Cause`, `uml.Comment` |
| `EdFishboneLineType` | `ed.Causes`, `uml.CommentLink` |
| `ed.Cause` | `category` |

## ed-freeform

`diagram: 'ed.freeform'`.

| Type | Values |
|---|---|
| `EdFreeformElementType` | `ed.Sticky`, `ed.Card`, `ed.Frame`, `uml.Comment` |
| `EdFreeformLineType` | `ed.Connector`, `uml.CommentLink` |
| `ed.Sticky` | `x`, `y`, `tone` |

## sysml-v2

`diagram: 'sysml.v2'`.

| Type | Values |
|---|---|
| `SysmlV2ElementType` | `sysml2.PartDef`, `sysml2.PartUsage`, `sysml2.RequirementDef`, `sysml2.RequirementUsage`, `sysml2.ActionDef`, `sysml2.PortDef`, `sysml2.ConstraintDef`, `sysml2.VerificationCase`, `sysml2.Package`, `uml.Comment` |
| `SysmlV2LineType` | `sysml2.Satisfy`, `sysml2.Verify`, `sysml2.Specialize`, `sysml2.Redefine`, `sysml2.Connect`, `uml.CommentLink` |
| `sysml2.RequirementDef` | `reqId`, `kerml` |
| `sysml2.PartDef` | `kerml` |

## ai-agent-graph

`diagram: 'ai.agent-graph'`.

| Type | Values |
|---|---|
| `AiAgentElementType` | `ai.Supervisor`, `ai.Agent`, `ai.Tool`, `ai.Memory`, `ai.Guardrail`, `ai.Router`, `ai.Crew` |
| `AiAgentLineType` | `ai.Delegate`, `ai.ToolCall`, `ai.MemoryRead`, `ai.GuardCheck`, `ai.Handoff` |
| `AiAgentProps` | `role`, `model`, `scope`, `mode`, `provider` |

## ai-rag-pipeline

`diagram: 'ai.rag-pipeline'`.

| Type | Values |
|---|---|
| `AiRagElementType` | `ai.Source`, `ai.Chunker`, `ai.Embedder`, `ai.VectorDB`, `ai.Reranker`, `ai.LLM`, `ai.Cache`, `ai.PipelineStage` |
| `AiRagLineType` | `ai.Ingest`, `ai.Embed`, `ai.Retrieve`, `ai.Rerank`, `ai.Prompt`, `ai.Flow` |
| `AiRagProps` | `dim`, `topK`, `chunkSize`, `model`, `metric`, `index`, `format` |

## ai-nn-arch

`diagram: 'ai.nn-arch'`.

| Type | Values |
|---|---|
| `AiNnElementType` | `ai.InputTensor`, `ai.Embedding`, `ai.Attention`, `ai.MLP`, `ai.Norm`, `ai.Residual`, `ai.OutputHead`, `ai.Block` |
| `AiNnLineType` | `ai.TensorFlow`, `ai.ResidualSkip`, `ai.HeadSplit` |
| `AiNnProps` | `shape`, `heads`, `params` |

## ai-mlops

`diagram: 'ai.mlops'`.

| Type | Values |
|---|---|
| `AiMlopsElementType` | `ai.FeatureStore`, `ai.Dataset`, `ai.TrainStage`, `ai.EvalStage`, `ai.ModelGate`, `ai.Registry`, `ai.ServingEndpoint`, `ai.Monitor`, `ai.StageGroup` |
| `AiMlopsLineType` | `ai.PipelineEdge`, `ai.Promote`, `ai.DriftFeedback` |
| `AiMlopsProps` | `metric`, `threshold`, `version`, `cadence`, `slo` |

## ai-context-budget

`diagram: 'ai.context-budget'`.

| Type | Values |
|---|---|
| `AiBudgetElementType` | `ai.BudgetSegment` |
| `AiBudgetCategory` | `system`, `rag`, `tools`, `history`, `output`, `free` |
| `AiBudgetProps` | `category`, `tokens`, `beforeTokens`; view `props.limit` |

## ai-eval-chart

`diagram: 'ai.eval-chart'`.

| Type | Values |
|---|---|
| `AiEvalElementType` | `ai.EvalScore`, `ai.EvalModel`, `ai.EvalBenchmark` |
| `AiEvalProps` | `model`, `benchmark`, `score`, `ciLow`, `ciHigh`, `passAtK` |

## fin-entity-tree

`diagram: 'fin.entity-tree'`.

| Type | Values |
|---|---|
| `FinEntityElementType` | `fin.HoldCo`, `fin.OpCo`, `fin.Subsidiary`, `fin.SPV`, `fin.Trust`, `fin.Branch`, `fin.Jurisdiction` |
| `FinEntityLineType` | `fin.Owns`, `fin.Controls`, `fin.Fiduciary` |
| `FinEntityProps` | `jurisdiction`, `equity`, `entityForm`, `pct` (on `fin.Owns`) |

## fin-fund-flow

`diagram: 'fin.fund-flow'`.

| Type | Values |
|---|---|
| `FinFundElementType` | `fin.Payer`, `fin.Merchant`, `fin.PSP`, `fin.Escrow`, `fin.Ledger`, `fin.ClearingHouse`, `fin.Bank`, `fin.Rail` |
| `FinFundLineType` | `fin.Payment`, `fin.Settlement`, `fin.FeeSplit`, `fin.Reconcile` |
| `FinFundProps` | `rail`, `currency`, `settlement`, `amount`, `fee` |

## sysml2-general

`diagram: 'sysml2.general'`.

| Type | Values |
|---|---|
| `Sysml2GeneralElementType` | `sysml2.PartDef`, `sysml2.PartUsage`, `sysml2.Attribute`, `sysml2.Port`, `sysml2.Requirement`, `sysml2.ActionDef`, `sysml2.ItemDef`, `sysml2.Package` |
| `Sysml2GeneralLineType` | `sysml2.Specialize`, `sysml2.Subset`, `sysml2.Redefine`, `sysml2.Composite`, `sysml2.Satisfy` |
| `sysml2.PartDef` | `attributes` |
| `sysml2.Attribute` | `valueType` |
| `sysml2.Requirement` | `reqId` |

## sysml2-interconnection

`diagram: 'sysml2.interconnection'`.

| Type | Values |
|---|---|
| `Sysml2InterconnectionElementType` | `sysml2.Part`, `sysml2.Port`, `sysml2.Interface`, `sysml2.Item`, `sysml2.Package` |
| `Sysml2InterconnectionLineType` | `sysml2.Flow`, `sysml2.Binding`, `sysml2.InterfaceConn`, `sysml2.Allocation` |
| `sysml2.Port` | `dir`, `item` |
| `sysml2.Part` | `type` |

## sys-stock-flow

`diagram: 'sys.stock-flow'`.

| Type | Values |
|---|---|
| `SysStockFlowElementType` | `sys.Stock`, `sys.FlowValve`, `sys.Auxiliary`, `sys.SourceSink`, `sys.LoopMarker` |
| `SysStockFlowLineType` | `sys.MaterialFlow`, `sys.InfoLink`, `sys.DelayLink` |
| `sys.Stock` | `initial`, `unit`, `level` |
| `sys.FlowValve` | `rate` |
| `sys.LoopMarker` | `polarity` |
| `sys.InfoLink` | `polarity` |

## sysml2-action-flow

`diagram: 'sysml2.action-flow'`.

| Type | Values |
|---|---|
| `Sysml2ActionFlowElementType` | `sysml2.StartNode`, `sysml2.Action`, `sysml2.Decision`, `sysml2.ForkJoin`, `sysml2.Pin`, `sysml2.DoneNode`, `sysml2.Partition` |
| `Sysml2ActionFlowLineType` | `sysml2.Succession`, `sysml2.ItemFlow`, `sysml2.ControlFlow` |
| `sysml2.Action` | `duration`, `guard` |

## sysml2-state-transition

`diagram: 'sysml2.state-transition'`.

| Type | Values |
|---|---|
| `Sysml2StateTransitionElementType` | `sysml2.InitialState`, `sysml2.State`, `sysml2.CompositeState`, `sysml2.Decision`, `sysml2.FinalState` |
| `Sysml2StateTransitionLineType` | `sysml2.Transition`, `sysml2.Exhibits` |
| `sysml2.State` | `entry`, `do`, `exit` |
| `sysml2.Transition` | `trigger`, `guard`, `effect` |

## sysml2-sequence

`diagram: 'sysml2.sequence'`.

| Type | Values |
|---|---|
| `Sysml2SequenceElementType` | `sysml2.PartLifeline`, `sysml2.ActorLifeline`, `sysml2.CombinedFragment` |
| `Sysml2SequenceLineType` | `sysml2.Message` |
| `sysml2.Message` | `sort` |
| `sysml2.CombinedFragment` | `operator`, `covers`, `fromMsg`, `toMsg` |

## sysml2-grid

`diagram: 'sysml2.grid'`.

| Type | Values |
|---|---|
| `Sysml2GridElementType` | `sysml2.RowItem`, `sysml2.ColItem` |
| `Sysml2GridLineType` | `sysml2.Satisfy`, `sysml2.Verify`, `sysml2.Allocate` |
| `sysml2.RowItem` | `kind`, `reqId` |
| `sysml2.ColItem` | `kind` |

## sysml2-browser

`diagram: 'sysml2.browser'`.

| Type | Values |
|---|---|
| `Sysml2BrowserElementType` | `sysml2.Package`, `sysml2.PartDef`, `sysml2.PartUsage`, `sysml2.Port`, `sysml2.Attribute`, `sysml2.Action`, `sysml2.Requirement` |
| `Sysml2BrowserLineType` | `sysml2.Contains` |
| `sysml2.PartUsage` | `type`, `mult` |
| `sysml2.Requirement` | `reqId` |

## sys-queuing

`diagram: 'sys.queuing'`.

| Type | Values |
|---|---|
| `SysQueuingElementType` | `sys.Arrival`, `sys.Queue`, `sys.Server`, `sys.Router`, `sys.Sink` |
| `SysQueuingLineType` | `sys.ArrivalFlow`, `sys.ServiceFlow`, `sys.RouteFlow`, `sys.FeedbackFlow` |
| `sys.Arrival` | `rate` |
| `sys.Queue` | `rho`, `discipline` |
| `sys.Server` | `mu`, `servers`, `rho` |
| `sys.RouteFlow` | `prob` |

## cloud-oci

`diagram: 'cloud.oci'`.

| Type | Values |
|---|---|
| `OciElementType` | `oci.Tenancy`, `oci.Compartment`, `oci.VCN`, `oci.Subnet`, `oci.DRG`, `oci.LoadBalancer`, `oci.OKE`, `oci.AutonomousDB`, `oci.Compute`, `oci.ObjectStorage`, `oci.Gateway`, `oci.Service` |
| `OciLineType` | `oci.RoutesTo`, `oci.Peering`, `oci.Connects`, `oci.Stores` |
| `OciProps` | `cidr`, `tier` (`public`, `private`, `db`), `region`, `shape`, `ad`, `workload` (`OLTP`, `DW`, `JSON`) |

## cloud-cloudflare

`diagram: 'cloud.cloudflare'`.

| Type | Values |
|---|---|
| `CloudflareElementType` | `cf.EdgePOP`, `cf.ZeroTrust`, `cf.WAF`, `cf.Worker`, `cf.DurableObject`, `cf.KV`, `cf.R2`, `cf.D1`, `cf.Queue`, `cf.Tunnel`, `cf.Origin`, `cf.Client` |
| `CloudflareLineType` | `cf.Routes`, `cf.Invokes`, `cf.Reads`, `cf.Writes`, `cf.TunnelsTo` |
| `CloudflareProps` | `colo`, `route`, `binding`, `tier` |

## cloud-alibaba

`diagram: 'cloud.alibaba'`.

| Type | Values |
|---|---|
| `AlibabaElementType` | `ali.Region`, `ali.VPC`, `ali.VSwitch`, `ali.SLB`, `ali.ECS`, `ali.ACK`, `ali.PolarDB`, `ali.OSS`, `ali.RocketMQ`, `ali.NAT`, `ali.Service` |
| `AlibabaLineType` | `ali.RoutesTo`, `ali.Connects`, `ali.Publishes`, `ali.Stores` |
| `AlibabaProps` | `region`, `zone`, `cidr`, `spec` |

## cloud-cncf

`diagram: 'cloud.cncf'`.

| Type | Values |
|---|---|
| `CncfElementType` | `cncf.Layer`, `cncf.Cluster`, `cncf.Ingress`, `cncf.Mesh`, `cncf.Runtime`, `cncf.Observability`, `cncf.Storage`, `cncf.Messaging`, `cncf.GitOps`, `cncf.Project` |
| `CncfLineType` | `cncf.RoutesTo`, `cncf.Scrapes`, `cncf.Schedules`, `cncf.Deploys`, `cncf.Persists` |
| `CncfProps` | `maturity` (`graduated`, `incubating`, `sandbox`), `project`, `layer` |

## cloud-hybrid

`diagram: 'cloud.hybrid'`.

| Type | Values |
|---|---|
| `HybridElementType` | `hybrid.OnPremDC`, `hybrid.CloudZone`, `hybrid.Interconnect`, `hybrid.BGPPeer`, `hybrid.DNS`, `hybrid.Gateway`, `hybrid.Workload`, `hybrid.Database` |
| `HybridLineType` | `hybrid.DirectLink`, `hybrid.Replicates`, `hybrid.BGP`, `hybrid.Failover`, `hybrid.RoutesTo` |
| `HybridProps` | `provider`, `bandwidth`, `sla`, `asn`, `redundant` |

## infra-floorplan

`diagram: 'infra.floorplan'`.

| Type | Values |
|---|---|
| `FloorplanElementType` | `dc.Room`, `dc.Aisle`, `dc.RackRow`, `dc.Rack`, `dc.CRAC`, `dc.PDU`, `dc.UPS`, `dc.Door` |
| `FloorplanLineType` | `dc.Airflow`, `dc.PowerFeed`, `dc.FiberTrunk` |
| `FloorplanProps` | `widthM`, `depthM`, `aisle` (`cold`, `hot`), `racks`, `kw`, `tons` |

## devops-cicd

`diagram: 'devops.cicd'`.

| Type | Values |
|---|---|
| `CicdElementType` | `cicd.Stage`, `cicd.Trigger`, `cicd.Build`, `cicd.Test`, `cicd.Scan`, `cicd.Gate`, `cicd.Artifact`, `cicd.Environment` |
| `CicdLineType` | `cicd.Next`, `cicd.Promotes`, `cicd.Publishes`, `cicd.Rollback` |
| `CicdProps` | `duration`, `status` (`pass`, `warn`, `fail`, `pending`), `gateKind` (`manual`, `canary`, `policy`), `env` (`dev`, `staging`, `prod`), `version` |

## devops-traffic-mesh

`diagram: 'devops.traffic-mesh'`.

| Type | Values |
|---|---|
| `TrafficMeshElementType` | `mesh.Ingress`, `mesh.Splitter`, `mesh.Service`, `mesh.Pod`, `mesh.Shadow` |
| `TrafficMeshLineType` | `mesh.Routes`, `mesh.Split`, `mesh.Mirror` |
| `TrafficMeshProps` | `version`, `weight`, `replicas`, `slo` |

## dist-consensus

`diagram: 'dist.consensus'`.

| Type | Values |
|---|---|
| `ConsensusElementType` | `cons.Cluster`, `cons.Leader`, `cons.Follower`, `cons.Candidate`, `cons.Client` |
| `ConsensusLineType` | `cons.AppendEntries`, `cons.RequestVote`, `cons.Heartbeat`, `cons.ClientWrite` |
| `ConsensusProps` | `term`, `role` (`leader`, `follower`, `candidate`), `commitIndex`, `log` |

## dist-streaming

`diagram: 'dist.streaming'`.

| Type | Values |
|---|---|
| `StreamingElementType` | `stream.Producer`, `stream.Topic`, `stream.Partition`, `stream.ConsumerGroup`, `stream.Consumer` |
| `StreamingLineType` | `stream.Produces`, `stream.Assigns`, `stream.Consumes`, `stream.DLQ` |
| `StreamingProps` | `partitions`, `offset`, `lag`, `key`, `group` |

## devops-telemetry

`diagram: 'devops.telemetry'`.

| Type | Values |
|---|---|
| `TelemetryElementType` | `tel.Service`, `tel.Collector`, `tel.Metrics`, `tel.Logs`, `tel.Traces`, `tel.AlertRule`, `tel.Pager` |
| `TelemetryLineType` | `tel.Emits`, `tel.Collects`, `tel.Evaluates`, `tel.Triggers` |
| `TelemetryProps` | `series`, `slo`, `threshold`, `latencyMs`, `errorRate`, `status` (`ok`, `warn`, `firing`) |

## devops-blast-radius

`diagram: 'devops.blast-radius'`.

| Type | Values |
|---|---|
| `BlastRadiusElementType` | `blast.Origin`, `blast.DirectDep`, `blast.Cascading`, `blast.CircuitBreaker`, `blast.Fallback` |
| `BlastRadiusLineType` | `blast.Propagates`, `blast.Isolates`, `blast.Degrades`, `blast.FallbacksTo` |
| `BlastRadiusProps` | `tier`, `severity` (`sev1`, `sev2`, `sev3`), `tripped`, `impactPct` |

## sec-attack-tree

`diagram: 'sec.attack-tree'`.

| Type | Values |
|---|---|
| `SecAttackTreeElementType` | `sec.ThreatGoal`, `sec.AndGate`, `sec.OrGate`, `sec.AttackStep`, `sec.Countermeasure` |
| `SecAttackTreeLineType` | `sec.Decomposes`, `sec.Requires`, `sec.Mitigates` |
| `SecAttackTreeProps` | `likelihood` (`low`, `medium`, `high`, `critical`), `cost`, `feasible` |

## sec-attack-matrix

`diagram: 'sec.attack-matrix'`.

| Type | Values |
|---|---|
| `SecAttackMatrixElementType` | `sec.Tactic`, `sec.Technique`, `sec.SubTechnique` |
| `SecAttackMatrixLineType` | `sec.KillChain`, `sec.Detects` |
| `SecAttackMatrixProps` | `tacticId`, `order`, `techniqueId`, `coverage` (`covered`, `partial`, `gap`), `detections` |

## rel-fault-tree

`diagram: 'rel.fault-tree'`.

| Type | Values |
|---|---|
| `RelFaultTreeElementType` | `rel.TopEvent`, `rel.IntermediateEvent`, `rel.Gate`, `rel.BasicEvent`, `rel.UndevelopedEvent`, `rel.HouseEvent` |
| `RelFaultTreeLineType` | `rel.FaultInput`, `rel.Conditioning` |
| `RelFaultTreeProps` | `gate` (`AND`, `OR`, `NAND`, `NOR`, `XOR`, `INHIBIT`, `PRIORITY-AND`), `p` (`0..1`), `state` (`TRUE`, `FALSE`) |

## sec-bowtie

`diagram: 'sec.bowtie'`.

| Type | Values |
|---|---|
| `SecBowtieElementType` | `sec.ThreatSource`, `sec.PreventiveBarrier`, `sec.HazardKnot`, `sec.RecoveryBarrier`, `sec.Consequence` |
| `SecBowtieLineType` | `sec.EscalationPath`, `sec.ConsequencePath` |
| `SecBowtieProps` | `effectiveness` (`0..1`), `likelihood`, `severity`, `rate` |

## sec-auth-flow

`diagram: 'sec.auth-flow'`.

| Type | Values |
|---|---|
| `SecAuthFlowElementType` | `sec.UserAgent`, `sec.ClientApp`, `sec.AuthServer`, `sec.ResourceAPI` |
| `SecAuthFlowLineType` | `sec.AuthMessage`, `sec.TokenExchange`, `sec.Redirect` |
| `SecAuthFlowProps` | `clientType` (`public`, `confidential`), `pkce`, `grant`, `protocol` (`OIDC`, `OAuth2`, `SAML`), `tls`, `scope` |

## rel-event-tree

`diagram: 'rel.event-tree'`.

| Type | Values |
|---|---|
| `RelEventTreeElementType` | `rel.InitiatingEvent`, `rel.BarrierBranch`, `rel.Outcome` |
| `RelEventTreeLineType` | `rel.BranchPath` |
| `RelEventTreeProps` | `freq`, `severity` (`safe`, `minor`, `major`, `catastrophic`), `branch` (`success`, `failure`), `prob` (`0..1`) |

## sec-privacy-flow

`diagram: 'sec.privacy-flow'`.

| Type | Values |
|---|---|
| `SecPrivacyFlowElementType` | `sec.ResidencyZone`, `sec.RetentionZone`, `sec.DataSubject`, `sec.ConsentGate`, `sec.Processor`, `sec.Anonymizer`, `sec.PIIVault` |
| `SecPrivacyFlowLineType` | `sec.PIIFlow`, `sec.AnonymizedFlow`, `sec.CrossBorderTransfer` |
| `SecPrivacyFlowProps` | `region`, `retention`, `piiClass` (`special`, `pii`, `anon`), `lawfulBasis`, `safeguard` (`SCC`, `Adequacy`, `BCR`), `encrypted` |

## sec-compliance-map

`diagram: 'sec.compliance-map'`.

| Type | Values |
|---|---|
| `SecComplianceMapElementType` | `sec.Framework`, `sec.FrameworkControl`, `sec.NormalizedControl`, `sec.Evidence` |
| `SecComplianceMapLineType` | `sec.MapsTo`, `sec.Evidences` |
| `SecComplianceMapProps` | `version`, `controlId`, `status` (`verified`, `in-progress`, `gap`), `owner`, `artifactType`, `collectedAt` |

## data-dimensional

`diagram: 'data.dimensional'`.

| Type | Values |
|---|---|
| `DimElementType` | `data.Schema`, `data.FactTable`, `data.DimensionTable`, `data.OutriggerTable`, `data.BridgeTable` |
| `DimLineType` | `data.FactJoin`, `data.SnowflakeJoin`, `data.BridgeJoin` |
| `DimProps` | `grain` (`data.FactTable`), `scd` (`1`/`2`/`3`/`6` on `data.DimensionTable`), column `primaryKey`, `foreignKey`, `measure` |

## data-lineage

`diagram: 'data.lineage'`.

| Type | Values |
|---|---|
| `LineageElementType` | `data.SourceDataset`, `data.TransformJob`, `data.TargetDataset`, `data.MetricAsset` |
| `LineageLineType` | `data.ColumnLineage`, `data.TableLineage`, `data.MetricFeed` |
| `LineageProps` | `engine`, `model`, `fromColumn`, `toColumn`, `mappings: [{ from, to }]` |

## data-ontology

`diagram: 'data.ontology'`.

| Type | Values |
|---|---|
| `OwlElementType` | `owl.Class`, `owl.Individual`, `owl.Datatype`, `owl.Literal`, `owl.Restriction` |
| `OwlLineType` | `owl.SubClassOf`, `owl.ObjectProperty`, `owl.DatatypeProperty`, `owl.RdfType`, `owl.EquivalentClass` |
| `OwlProps` | `prefix`, `iri`, `cardinality` |

## data-chen-er

`diagram: 'data.chen-er'`.

| Type | Values |
|---|---|
| `ChenElementType` | `chen.Entity`, `chen.WeakEntity`, `chen.Relationship`, `chen.IdentifyingRelationship`, `chen.Attribute`, `chen.KeyAttribute`, `chen.MultivaluedAttribute`, `chen.DerivedAttribute` |
| `ChenLineType` | `chen.Link`, `chen.TotalParticipation`, `chen.AttrLink` |
| `ChenProps` | `cardinality` (`1`, `N`, `M`) |

## data-vault

`diagram: 'data.vault'`.

| Type | Values |
|---|---|
| `VaultElementType` | `dv.Hub`, `dv.Link`, `dv.Satellite`, `dv.PointInTime`, `dv.Bridge`, `dv.Stage` |
| `VaultLineType` | `dv.HubLink`, `dv.SatelliteOf`, `dv.StageLoad` |
| `VaultProps` | `businessKey`, `temporal`, column `hashKey`, `temporal` |

## data-query-plan

`diagram: 'data.query-plan'`.

| Type | Values |
|---|---|
| `QueryPlanElementType` | `qp.SeqScan`, `qp.IndexScan`, `qp.HashJoin`, `qp.MergeJoin`, `qp.NestedLoop`, `qp.Sort`, `qp.Aggregate`, `qp.Limit`, `qp.Exchange` |
| `QueryPlanLineType` | `qp.TupleFlow`, `qp.Broadcast` |
| `QueryPlanProps` | `cost`, `rows`, `relation`, `filter` |

## lean-vsm

`diagram: 'lean.vsm'`.

| Type | Values |
|---|---|
| `VsmElementType` | `vsm.Supplier`, `vsm.Customer`, `vsm.ProductionControl`, `vsm.Process`, `vsm.Inventory`, `vsm.Supermarket`, `vsm.Ship` |
| `VsmLineType` | `vsm.PushFlow`, `vsm.PullFlow`, `vsm.InfoFlow`, `vsm.ElectronicInfo` |
| `VsmProps` | `ct`, `co`, `uptime`, `operators`, `qty`, `waitDays`, `schedule` |

## proc-dmn

`diagram: 'proc.dmn'`.

| Type | Values |
|---|---|
| `DmnElementType` | `dmn.Decision`, `dmn.InputData`, `dmn.KnowledgeSource`, `dmn.BusinessKnowledgeModel`, `dmn.TextAnnotation` |
| `DmnLineType` | `dmn.InformationRequirement`, `dmn.KnowledgeRequirement`, `dmn.AuthorityRequirement` |
| `DmnProps` | `hitPolicy` (`U`/`F`/`P`/`A`/`C`/`R`/`O`), `output`, `inputs`, `rules`, `source` |

## proc-petri-net

`diagram: 'proc.petri-net'`.

| Type | Values |
|---|---|
| `PetriElementType` | `petri.Place`, `petri.SinkPlace`, `petri.Transition`, `petri.TimedTransition` |
| `PetriLineType` | `petri.Arc`, `petri.InhibitorArc`, `petri.ResetArc` |
| `PetriProps` | `tokens` (integer >= 0), `weight` |

## proc-sipoc

`diagram: 'proc.sipoc'`.

| Type | Values |
|---|---|
| `SipocElementType` | `sipoc.Supplier`, `sipoc.Input`, `sipoc.Process`, `sipoc.Output`, `sipoc.Customer` |
| `SipocLineType` | `sipoc.Flow`, `sipoc.Feedback` |
| `SipocProps` | `spec` |

## proc-cmmn

`diagram: 'proc.cmmn'`.

| Type | Values |
|---|---|
| `CmmnElementType` | `cmmn.CasePlanModel`, `cmmn.Stage`, `cmmn.HumanTask`, `cmmn.ProcessTask`, `cmmn.CaseTask`, `cmmn.Milestone`, `cmmn.EventListener` |
| `CmmnLineType` | `cmmn.EntrySentry`, `cmmn.ExitSentry`, `cmmn.Discretionary`, `cmmn.OnPart` |
| `CmmnProps` | `role`, `discretionary`, `condition` |

## proc-epc

`diagram: 'proc.epc'`.

| Type | Values |
|---|---|
| `EpcElementType` | `epc.Event`, `epc.Function`, `epc.And`, `epc.Or`, `epc.Xor`, `epc.OrgUnit`, `epc.DataObject` |
| `EpcLineType` | `epc.ControlFlow`, `epc.OrgAssign`, `epc.DataLink` |
| `EpcProps` | `system` |

## proc-idef0

`diagram: 'proc.idef0'`.

| Type | Values |
|---|---|
| `Idef0ElementType` | `idef0.Function`, `idef0.Input`, `idef0.Control`, `idef0.Mechanism`, `idef0.Output` |
| `Idef0LineType` | `idef0.InputArrow`, `idef0.ControlArrow`, `idef0.MechanismArrow`, `idef0.OutputArrow`, `idef0.CallArrow` |
| `Idef0Props` | `nodeNumber` (e.g. `A1`, `A2`) |

## chart-donut

`diagram: 'chart.donut'`.

| Type | Values |
|---|---|
| `ChartDonutElementType` | `chart.Slice`, `chart.Gauge` |
| `ChartDonutLineType` | none |
| `chart.Slice` | `value`, `category`, `variant` |

## chart-boxplot

`diagram: 'chart.boxplot'`.

| Type | Values |
|---|---|
| `ChartBoxplotElementType` | `chart.Distribution` |
| `ChartBoxplotLineType` | none |
| `chart.Distribution` | `min`, `q1`, `median`, `q3`, `max`, `outliers`, `violin`, `samples` |

## chart-pareto

`diagram: 'chart.pareto'`.

| Type | Values |
|---|---|
| `ChartParetoElementType` | `chart.Category` |
| `ChartParetoLineType` | none |
| `chart.Category` | `value` |

## chart-sunburst

`diagram: 'chart.sunburst'`.

| Type | Values |
|---|---|
| `ChartSunburstElementType` | `chart.Sector`, `chart.Root` |
| `ChartSunburstLineType` | none |
| `chart.Sector` | `value` |

## chart-chord

`diagram: 'chart.chord'`.

| Type | Values |
|---|---|
| `ChartChordElementType` | `chart.Entity` |
| `ChartChordLineType` | `chart.Chord` |
| `chart.Entity` | `value` |
| `chart.Chord` | `value` |

## chart-bullet

`diagram: 'chart.bullet'`.

| Type | Values |
|---|---|
| `ChartBulletElementType` | `chart.Metric` |
| `ChartBulletLineType` | none |
| `chart.Metric` | `actual`, `target`, `prev`, `ranges` |

## chart-slope

`diagram: 'chart.slope'`.

| Type | Values |
|---|---|
| `ChartSlopeElementType` | `chart.Slope` |
| `ChartSlopeLineType` | none |
| `chart.Slope` | `before`, `after` |

## chart-bump

`diagram: 'chart.bump'`.

| Type | Values |
|---|---|
| `ChartBumpElementType` | `chart.Series`, `chart.Point` |
| `ChartBumpLineType` | none |
| `chart.Series` | `ranks` |

## chart-dumbbell

`diagram: 'chart.dumbbell'`.

| Type | Values |
|---|---|
| `ChartDumbbellElementType` | `chart.Range` |
| `ChartDumbbellLineType` | none |
| `chart.Range` | `start`, `end` |

## chart-ridgeline

`diagram: 'chart.ridgeline'`.

| Type | Values |
|---|---|
| `ChartRidgelineElementType` | `chart.Ridge` |
| `ChartRidgelineLineType` | none |
| `chart.Ridge` | `values`, `peak`, `group` |

## chart-upset

`diagram: 'chart.upset'`.

| Type | Values |
|---|---|
| `ChartUpsetElementType` | `chart.Set`, `chart.Intersection` |
| `ChartUpsetLineType` | none |
| `chart.Set` | `size` |
| `chart.Intersection` | `sets`, `size` |

## chart-calendar

`diagram: 'chart.calendar'`.

| Type | Values |
|---|---|
| `ChartCalendarElementType` | `chart.Day` |
| `ChartCalendarLineType` | none |
| `chart.Day` | `date`, `value`, `week`, `day` |

## chart-candlestick

`diagram: 'chart.candlestick'`.

| Type | Values |
|---|---|
| `ChartCandlestickElementType` | `chart.Candle` |
| `ChartCandlestickLineType` | none |
| `chart.Candle` | `open`, `high`, `low`, `close`, `volume` |

## chart-parallel

`diagram: 'chart.parallel'`.

| Type | Values |
|---|---|
| `ChartParallelElementType` | `chart.Axis`, `chart.Series` |
| `ChartParallelLineType` | none |
| `chart.Axis` | `min`, `max`, `unit` |
| `chart.Series` | `values`, `highlight` |

## chart-marimekko

`diagram: 'chart.marimekko'`.

| Type | Values |
|---|---|
| `ChartMarimekkoElementType` | `chart.Column`, `chart.Tile` |
| `ChartMarimekkoLineType` | none |
| `chart.Tile` | `column`, `row`, `value` |

## chart-alluvial

`diagram: 'chart.alluvial'`.

| Type | Values |
|---|---|
| `ChartAlluvialElementType` | `chart.Stage` |
| `ChartAlluvialLineType` | `chart.Flow` |
| `chart.Stage` | `step`, `cohort`, `value` |
| `chart.Flow` | `value` |

## chart-forest

`diagram: 'chart.forest'`.

| Type | Values |
|---|---|
| `ChartForestElementType` | `chart.Study`, `chart.Summary` |
| `ChartForestLineType` | none |
| `chart.Study` | `effect`, `ciLow`, `ciHigh`, `weight` |
| `chart.Summary` | `effect`, `ciLow`, `ciHigh` |

## chart-hexmap

`diagram: 'chart.hexmap'`.

| Type | Values |
|---|---|
| `ChartHexmapElementType` | `chart.Hex` |
| `ChartHexmapLineType` | none |
| `chart.Hex` | `q`, `r`, `code`, `value`, `cluster` |

## strat-canvas

`diagram: 'strat.canvas'`.

| Type | Values |
|---|---|
| `StratCanvasElementType` | `strat.CanvasItem`, `strat.Sticky`, `uml.Comment` |
| `StratCanvasLineType` | `strat.Dependency`, `uml.CommentLink` |
| `StratCanvasProps` | `block` (`kp`/`ka`/`kr`/`vp`/`cr`/`ch`/`cs`/`cost`/`rev`), `tone`, `metric`, `mode` (`lean` on view) |

## strat-driver-tree

`diagram: 'strat.driver-tree'`.

| Type | Values |
|---|---|
| `StratDriverElementType` | `strat.Kpi`, `strat.Driver`, `strat.Lever`, `uml.Comment` |
| `StratDriverLineType` | `strat.Formula`, `uml.CommentLink` |
| `StratDriverProps` | `value`, `delta`, `operator` (`+`, `-`, `*`, `×`, `/`, `=`) |

## strat-roadmap

`diagram: 'strat.roadmap'`.

| Type | Values |
|---|---|
| `StratRoadmapElementType` | `strat.Theme`, `strat.Initiative`, `strat.Milestone`, `uml.Comment` |
| `StratRoadmapLineType` | `strat.Dependency`, `uml.CommentLink` |
| `StratRoadmapProps` | `horizon`, `status`, `owner`, `horizons` (array on view props) |

## strat-vpc

`diagram: 'strat.vpc'`.

| Type | Values |
|---|---|
| `StratVpcElementType` | `strat.Product`, `strat.GainCreator`, `strat.PainReliever`, `strat.Job`, `strat.Gain`, `strat.Pain`, `uml.Comment` |
| `StratVpcLineType` | `strat.Fit`, `uml.CommentLink` |
| `StratVpcProps` | `zone`, `tone` |

## strat-matrix-2x2

`diagram: 'strat.matrix-2x2'`.

| Type | Values |
|---|---|
| `StratMatrixElementType` | `strat.Item`, `strat.Sticky`, `uml.Comment` |
| `StratMatrixLineType` | `strat.Move`, `uml.CommentLink` |
| `StratMatrixProps` | `col`, `row`, `score`, `tone`; view `cols`, `rows`, `colLabels`, `rowLabels`, `xLabel`, `yLabel` |

## strat-five-forces

`diagram: 'strat.five-forces'`.

| Type | Values |
|---|---|
| `StratForcesElementType` | `strat.Rivalry`, `strat.Force`, `uml.Comment` |
| `StratForcesLineType` | `strat.Pressure`, `uml.CommentLink` |
| `StratForcesProps` | `force` (`rivalry`/`entrants`/`buyers`/`suppliers`/`substitutes`), `intensity` (`1..5`), `summary` |

## strat-empathy-map

`diagram: 'strat.empathy-map'`.

| Type | Values |
|---|---|
| `StratEmpathyElementType` | `strat.Persona`, `strat.Insight`, `uml.Comment` |
| `StratEmpathyLineType` | `strat.Relation`, `uml.CommentLink` |
| `StratEmpathyProps` | `quadrant` (`says`/`thinks`/`does`/`feels`/`pains`/`gains`), `tone` |

## strat-double-diamond

`diagram: 'strat.double-diamond'`.

| Type | Values |
|---|---|
| `StratDiamondElementType` | `strat.Phase`, `strat.Deliverable`, `strat.Gate`, `uml.Comment` |
| `StratDiamondLineType` | `strat.Flow`, `uml.CommentLink` |
| `StratDiamondProps` | `phase` (`discover`/`define`/`develop`/`deliver`), `deliverable`, `tone` |

## strat-feature-matrix

`diagram: 'strat.feature-matrix'`.

| Type | Values |
|---|---|
| `StratFeatureElementType` | `strat.Product`, `strat.Feature`, `uml.Comment` |
| `StratFeatureLineType` | `strat.Compare`, `uml.CommentLink` |
| `StratFeatureProps` | `isOurs`, `price` on `strat.Product`; `category`, `scores` (`full`/`partial`/`none` map) on `strat.Feature` |

## ux-wireframe

`diagram: 'ux.wireframe'`.

| Type | Values |
|---|---|
| `UxWireframeElementType` | `ux.Screen`, `ux.Modal`, `ux.Drawer`, `uml.Comment` |
| `UxWireframeLineType` | `ux.Transition`, `ux.Click`, `ux.Redirect`, `uml.CommentLink` |
| `UxWireframeProps` | `url`, `cta`, `blocks` (array of skeleton block types), `tone` |

## ux-sitemap

`diagram: 'ux.sitemap'`.

| Type | Values |
|---|---|
| `UxSitemapElementType` | `ux.Home`, `ux.Section`, `ux.Page`, `ux.Modal`, `ux.Redirect`, `uml.Comment` |
| `UxSitemapLineType` | `ux.NavLink`, `ux.Redirect`, `uml.CommentLink` |
| `UxSitemapProps` | `slug`, `auth` (boolean), `tone` |

## ed-concept-map

`diagram: 'ed.concept-map'`.

| Type | Values |
|---|---|
| `EdConceptElementType` | `ed.FocusQuestion`, `ed.Concept`, `ed.Note`, `uml.Comment` |
| `EdConceptLineType` | `ed.Proposition`, `ed.CrossLink`, `uml.CommentLink` |
| `EdConceptProps` | `domain`, `question`, `focus` (boolean), `crossLink` (boolean on edge) |

## ed-argument-map

`diagram: 'ed.argument-map'`.

| Type | Values |
|---|---|
| `EdArgumentElementType` | `ed.Claim`, `ed.Reason`, `ed.Objection`, `ed.Rebuttal`, `ed.Evidence`, `uml.Comment` |
| `EdArgumentLineType` | `ed.Supports`, `ed.Objects`, `ed.Rebuts`, `ed.Cites`, `uml.CommentLink` |
| `EdArgumentProps` | `warrant`, `source`, `citation`, `stance` (`+`/`-`) |

## cs-automata

`diagram: 'cs.automata'`.

| Type | Values |
|---|---|
| `CsAutomataElementType` | `cs.StartState`, `cs.State`, `cs.AcceptState`, `cs.RejectState`, `uml.Comment` |
| `CsAutomataLineType` | `cs.Transition`, `cs.EpsilonTransition`, `uml.CommentLink` |
| `cs.State` | `initial`, `accepting`, `tone` |
| `cs.Transition` | `symbol` |

## cs-railroad

`diagram: 'cs.railroad'`.

| Type | Values |
|---|---|
| `CsRailroadElementType` | `cs.Start`, `cs.Terminal`, `cs.NonTerminal`, `cs.End`, `uml.Comment` |
| `CsRailroadLineType` | `cs.Sequence`, `cs.Branch`, `cs.Loop`, `uml.CommentLink` |
| `cs.Terminal` | `lane`, `tone` |

## cs-memory

`diagram: 'cs.memory'`.

| Type | Values |
|---|---|
| `CsMemoryElementType` | `cs.Region`, `cs.Frame`, `cs.Field`, `cs.Padding`, `cs.HeapBlock`, `uml.Comment` |
| `CsMemoryLineType` | `cs.Pointer`, `cs.References`, `uml.CommentLink` |
| `cs.Field` | `offset`, `size`, `address`, `pointer` |

## cs-data-struct

`diagram: 'cs.data-struct'`.

| Type | Values |
|---|---|
| `CsDataStructElementType` | `cs.ListNode`, `cs.BTreeNode`, `cs.TrieNode`, `cs.NullPtr`, `uml.Comment` |
| `CsDataStructLineType` | `cs.Pointer`, `cs.Child`, `uml.CommentLink` |
| `cs.ListNode` | `nextNull`, `index` |
| `cs.BTreeNode` | `keys` |

## cs-ast

`diagram: 'cs.ast'`.

| Type | Values |
|---|---|
| `CsAstElementType` | `cs.Statement`, `cs.Expression`, `cs.Operator`, `cs.Identifier`, `cs.Literal`, `uml.Comment` |
| `CsAstLineType` | `cs.Child`, `cs.Left`, `cs.Right`, `uml.CommentLink` |
| `cs.Operator` | `span`, `tone` |

## cs-kmap

`diagram: 'cs.kmap'`.

| Type | Values |
|---|---|
| `CsKmapElementType` | `cs.Cell`, `cs.Implicant`, `uml.Comment` |
| `CsKmapLineType` | `cs.Covers`, `uml.CommentLink` |
| `cs.Cell` | `row`, `col`, `minterm`, `value` |
| `cs.Implicant` | `cells` |

## cs-statechart

`diagram: 'cs.statechart'`.

| Type | Values |
|---|---|
| `CsStatechartElementType` | `cs.Superstate`, `cs.Region`, `cs.State`, `cs.Initial`, `cs.ShallowHistory`, `cs.DeepHistory`, `cs.Final`, `uml.Comment` |
| `CsStatechartLineType` | `cs.Transition`, `uml.CommentLink` |
| `cs.State` | `entry`, `do`, `exit` |

## hw-logic-gates

`diagram: 'hw.logic-gates'`.

| Type | Values |
|---|---|
| `HwLogicGatesElementType` | `hw.Input`, `hw.AndGate`, `hw.OrGate`, `hw.NandGate`, `hw.NorGate`, `hw.XorGate`, `hw.NotGate`, `hw.FlipFlop`, `hw.Output`, `uml.Comment` |
| `HwLogicGatesLineType` | `hw.Wire`, `hw.Bus`, `hw.Clock`, `uml.CommentLink` |
| `hw.AndGate` | `level`, `kind` |

## hw-schematic

`diagram: 'hw.schematic'`.

| Type | Values |
|---|---|
| `HwSchematicElementType` | `hw.VCC`, `hw.Resistor`, `hw.Capacitor`, `hw.Inductor`, `hw.Diode`, `hw.IC`, `hw.GND`, `uml.Comment` |
| `HwSchematicLineType` | `hw.Net`, `hw.PowerNet`, `uml.CommentLink` |
| `hw.Resistor` | `value` |

## ind-pid

`diagram: 'ind.pid'`.

| Type | Values |
|---|---|
| `IndPidElementType` | `ind.Vessel`, `ind.Pump`, `ind.Valve`, `ind.HeatExchanger`, `ind.Instrument`, `ind.Sensor`, `uml.Comment` |
| `IndPidLineType` | `ind.ProcessPipe`, `ind.SignalLine`, `ind.PneumaticLine`, `uml.CommentLink` |
| `ind.Instrument` | `tag` |

## ind-ladder

`diagram: 'ind.ladder'`.

| Type | Values |
|---|---|
| `IndLadderElementType` | `ind.NOContact`, `ind.NCContact`, `ind.Timer`, `ind.Coil`, `ind.ResetCoil`, `uml.Comment` |
| `IndLadderLineType` | `ind.RungWire`, `ind.BranchWire`, `uml.CommentLink` |
| `ind.NOContact` | `rung`, `address` |

## ind-fluid

`diagram: 'ind.fluid'`.

| Type | Values |
|---|---|
| `IndFluidElementType` | `ind.PumpSource`, `ind.Reservoir`, `ind.SpoolValve`, `ind.ReliefValve`, `ind.Cylinder`, `uml.Comment` |
| `IndFluidLineType` | `ind.SupplyLine`, `ind.ReturnLine`, `ind.PilotLine`, `uml.CommentLink` |
| `ind.SpoolValve` | `ports`, `pressure` |

## sci-network-graph

`diagram: 'sci.network-graph'`.

| Type | Values |
|---|---|
| `SciNetworkGraphElementType` | `sci.Cluster`, `sci.NetNode`, `uml.Comment` |
| `SciNetworkGraphLineType` | `sci.WeightedEdge`, `uml.CommentLink` |
| `sci.NetNode` | `centrality`, `cluster`, `tone` |
| `sci.WeightedEdge` | `weight`, `directed`, `shortestPath` |

## sci-phylo

`diagram: 'sci.phylo'`.

| Type | Values |
|---|---|
| `SciPhyloElementType` | `sci.Clade`, `sci.Taxon`, `uml.Comment` |
| `SciPhyloLineType` | `sci.Evolution`, `uml.CommentLink` |
| `sci.Clade` | `branchLength`, `bootstrap`, `tone` |
| `sci.Taxon` | `branchLength`, `group`, `tone` |

## math-markov

`diagram: 'math.markov'`.

| Type | Values |
|---|---|
| `MathMarkovElementType` | `math.MarkovState`, `uml.Comment` |
| `MathMarkovLineType` | `math.Transition`, `uml.CommentLink` |
| `math.MarkovState` | `stationary`, `initial`, `absorbing`, `tone` |
| `math.Transition` | `prob` |

## sci-chem

`diagram: 'sci.chem'`.

| Type | Values |
|---|---|
| `SciChemElementType` | `sci.Molecule`, `sci.Reagent`, `sci.LabStep`, `uml.Comment` |
| `SciChemLineType` | `sci.Reaction`, `sci.SideProduct`, `uml.CommentLink` |
| `sci.Molecule` | `formula`, `ring`, `stoich`, `tone` |
| `sci.Reaction` | `catalyst`, `temp`, `solvent`, `yield`, `reversible` |

## sci-math-plot

`diagram: 'sci.math-plot'`.

| Type | Values |
|---|---|
| `SciMathPlotElementType` | `sci.FunctionCurve`, `sci.PlotPoint`, `sci.VectorField`, `uml.Comment` |
| `SciMathPlotLineType` | `sci.Tangent`, `uml.CommentLink` |
| `sci.FunctionCurve` | `fn`, `amp`, `freq`, `shift`, `shadeIntegral`, `tone` |
| `sci.PlotPoint` | `x`, `y`, `kind`, `tone` |
| `sci.VectorField` | `field`, `tone` |

## sci-genogram

`diagram: 'sci.genogram'`.

| Type | Values |
|---|---|
| `SciGenogramElementType` | `sci.Person`, `sci.Pregnancy`, `uml.Comment` |
| `SciGenogramLineType` | `sci.Union`, `sci.ParentChild`, `uml.CommentLink` |
| `sci.Person` | `sex`, `age`, `deceased`, `proband`, `affected`, `condition`, `generation`, `tone` |
| `sci.Union` | `status`, `year` |
